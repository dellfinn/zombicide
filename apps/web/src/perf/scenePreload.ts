import { loadGltfAsset } from "../visual/assets/assetLoader.ts";
import { PIECE_MANIFEST, resolveAssetUrl } from "../visual/assets/assetManifest.ts";
import { EQUIPMENT_CARD_CATALOG } from "../visual/hud/equipmentCardCatalog.ts";
import { collectWarmupEnemyAssetUrls } from "./shaderWarmup.ts";

export interface ScenePreloadSurvivorInput {
  readonly modelUrl?: string | null;
  readonly animationUrl?: string | null;
}

export interface ScenePreloadOptions {
  readonly survivors?: readonly ScenePreloadSurvivorInput[];
  readonly includeEnemies?: boolean;
  readonly includeVaults?: boolean;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly isCancelled?: () => boolean;
  readonly loadAsset?: (url: string) => Promise<unknown>;
  readonly onProgress?: (progress: {
    readonly loaded: number;
    readonly total: number;
    readonly percent: number;
  }) => void;
}

export interface ScenePreloadResult {
  readonly totalUrls: number;
  readonly loadedCount: number;
  readonly failedCount: number;
  readonly timedOut: boolean;
}

const DEFAULT_PRELOAD_TIMEOUT_MS = 12_000;

const CRITICAL_PIECE_IDS = [
  "cripta-amarela-fechada",
  "cripta-violeta-fechada",
  "primeiro-jogador",
] as const;

const DEFERRED_PIECE_IDS = ["cripta-amarela-aberta", "cripta-violeta-aberta"] as const;

function addIfValid(set: Set<string>, url: string | null | undefined): void {
  if (typeof url !== "string") return;
  const trimmed = url.trim();
  if (trimmed.length === 0) return;
  set.add(trimmed);
}

/**
 * Coleta a lista deduplicada de URLs de GLBs críticos para renderizar a mesa sem
 * pop-in tardio nem flash de modelos procedurais ao spawnar zumbis.
 */
export function collectCriticalBoardAssetUrls(
  params: {
    readonly survivors?: readonly ScenePreloadSurvivorInput[];
    readonly includeEnemies?: boolean;
    readonly includeVaults?: boolean;
    readonly baseUrl?: string;
  } = {},
): readonly string[] {
  const urls = new Set<string>();
  const includeEnemies = params.includeEnemies ?? true;
  const includeVaults = params.includeVaults ?? true;

  if (includeEnemies) {
    for (const enemy of collectWarmupEnemyAssetUrls(params.baseUrl)) {
      addIfValid(urls, enemy.modelUrl);
      addIfValid(urls, enemy.animationUrl);
    }
  }

  for (const survivor of params.survivors ?? []) {
    addIfValid(urls, survivor.modelUrl);
    addIfValid(urls, survivor.animationUrl);
  }

  for (const pieceId of CRITICAL_PIECE_IDS) {
    if (!includeVaults && pieceId.startsWith("cripta-")) continue;
    const entry = PIECE_MANIFEST[pieceId];
    addIfValid(urls, resolveAssetUrl(entry.path, params.baseUrl));
  }

  return [...urls];
}

/**
 * Pré-carrega em paralelo todos os modelos GLB críticos da mesa 3D enquanto o
 * `GameLoadingOverlay` permanece visível, reportando progresso incremental (0..100)
 * e respeitando um timeout de segurança para nunca travar o loading em falhas de rede.
 */
export async function preloadBoardSceneAssets(
  options: ScenePreloadOptions = {},
): Promise<ScenePreloadResult> {
  const isCancelled = options.isCancelled ?? (() => false);
  const loader = options.loadAsset ?? loadGltfAsset;
  const timeoutMs = options.timeoutMs ?? DEFAULT_PRELOAD_TIMEOUT_MS;
  const urls = collectCriticalBoardAssetUrls({
    survivors: options.survivors,
    includeEnemies: options.includeEnemies,
    includeVaults: options.includeVaults,
    baseUrl: options.baseUrl,
  });

  const totalUrls = urls.length;
  if (totalUrls === 0) {
    options.onProgress?.({ loaded: 0, total: 0, percent: 100 });
    return { totalUrls: 0, loadedCount: 0, failedCount: 0, timedOut: false };
  }

  let loadedCount = 0;
  let failedCount = 0;
  let settledCount = 0;

  options.onProgress?.({ loaded: 0, total: totalUrls, percent: 5 });

  const allLoaded = Promise.all(
    urls.map((url) =>
      loader(url)
        .then(() => {
          loadedCount += 1;
          return true;
        })
        .catch(() => {
          failedCount += 1;
          return false;
        })
        .finally(() => {
          settledCount += 1;
          if (!isCancelled()) {
            const percent = Math.min(99, Math.max(5, Math.round((settledCount / totalUrls) * 95)));
            options.onProgress?.({ loaded: settledCount, total: totalUrls, percent });
          }
        }),
    ),
  ).then(() => false as const);

  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<true>((resolve) => {
    timerId = setTimeout(() => {
      resolve(true);
    }, timeoutMs);
  });

  const timedOut = await Promise.race([allLoaded, timeoutPromise]);
  if (timerId !== null) {
    clearTimeout(timerId);
  }

  if (!isCancelled()) {
    options.onProgress?.({ loaded: settledCount, total: totalUrls, percent: 100 });
  }

  return {
    totalUrls,
    loadedCount,
    failedCount,
    timedOut,
  };
}

let equipmentCardArtsWarmed = false;

/**
 * Pré-carrega e decodifica em segundo plano as artes `.webp` do baralho base
 * de Black Plague em pequenos lotes ociosos (chamado apenas após `isSceneReady`
 * para não competir com o loading inicial da mesa 3D).
 */
export function scheduleEquipmentCardArtPrewarm(baseUrl?: string): () => void {
  if (equipmentCardArtsWarmed || typeof Image === "undefined") {
    return () => {
      /* no-op */
    };
  }
  equipmentCardArtsWarmed = true;

  const coreEntries = Object.values(EQUIPMENT_CARD_CATALOG).filter((entry) => entry.isBlackPlague);
  const BATCH_SIZE = 3;
  const INITIAL_DELAY_MS = 1200;
  let cursor = 0;
  let cancelled = false;
  let idleId: number | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const scheduleNext = () => {
    if (cancelled || cursor >= coreEntries.length) return;
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(runBatch, { timeout: 1500 });
    } else {
      timerId = setTimeout(runBatch, 120);
    }
  };

  const runBatch = (deadline?: IdleDeadline) => {
    idleId = null;
    timerId = null;
    if (cancelled || cursor >= coreEntries.length) return;
    if (
      deadline !== undefined &&
      !deadline.didTimeout &&
      typeof deadline.timeRemaining === "function" &&
      deadline.timeRemaining() < 6
    ) {
      scheduleNext();
      return;
    }
    const end = Math.min(coreEntries.length, cursor + BATCH_SIZE);
    for (; cursor < end; cursor += 1) {
      const entry = coreEntries[cursor];
      const cleanPath = entry.imagePath.replace(/^\/+/, "");
      const src =
        baseUrl === undefined || baseUrl === "" || baseUrl === "/"
          ? `/${cleanPath}`
          : `${baseUrl.replace(/\/+$/, "")}/${cleanPath}`;
      const img = new Image();
      img.decoding = "async";
      img.src = src;
      if (typeof img.decode === "function") {
        void img.decode().catch(() => {
          /* ignora falhas de rede/decode em segundo plano */
        });
      }
    }
    scheduleNext();
  };

  timerId = setTimeout(scheduleNext, INITIAL_DELAY_MS);

  return () => {
    cancelled = true;
    if (
      idleId !== null &&
      typeof window !== "undefined" &&
      typeof window.cancelIdleCallback === "function"
    ) {
      window.cancelIdleCallback(idleId);
    }
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  };
}

/**
 * Agenda tarefas secundárias de pré-aquecimento (pool de clones GLTF de zumbis
 * e artes `.webp` das cartas) somente após a cena 3D ser liberada ao jogador.
 */
export function schedulePostReadyPrewarm(baseUrl?: string): () => void {
  let cancelled = false;
  let cancelEnemyPool: (() => void) | null = null;

  for (const pieceId of DEFERRED_PIECE_IDS) {
    const entry = PIECE_MANIFEST[pieceId];
    const url = resolveAssetUrl(entry.path, baseUrl);
    if (url.trim().length > 0) {
      void loadGltfAsset(url).catch(() => {
        /* ignora falha silenciosamente em segundo plano */
      });
    }
  }

  void (async () => {
    try {
      const { scheduleProgressiveEnemyPoolPrewarm } =
        await import("../visual/enemies/enemyModelPool.ts");
      if (!cancelled) {
        cancelEnemyPool = scheduleProgressiveEnemyPoolPrewarm(baseUrl);
      }
    } catch {
      /* ignora falha em ambientes headless/teste sem bundle completo */
    }
  })();

  const cancelCardArt = scheduleEquipmentCardArtPrewarm(baseUrl);
  return () => {
    cancelled = true;
    cancelEnemyPool?.();
    cancelCardArt();
  };
}
