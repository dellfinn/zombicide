import { loadGltfAsset } from "../visual/assets/assetLoader.ts";
import { PIECE_MANIFEST, resolveAssetUrl } from "../visual/assets/assetManifest.ts";
import { collectWarmupEnemyAssetUrls } from "./shaderWarmup.ts";

export interface ScenePreloadSurvivorInput {
  readonly modelUrl?: string | null;
  readonly animationUrl?: string | null;
}

export interface ScenePreloadOptions {
  readonly survivors?: readonly ScenePreloadSurvivorInput[];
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
  "cripta-amarela-aberta",
  "cripta-violeta-fechada",
  "cripta-violeta-aberta",
  "primeiro-jogador",
] as const;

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
    readonly baseUrl?: string;
  } = {},
): readonly string[] {
  const urls = new Set<string>();

  for (const enemy of collectWarmupEnemyAssetUrls(params.baseUrl)) {
    addIfValid(urls, enemy.modelUrl);
    addIfValid(urls, enemy.animationUrl);
  }

  for (const survivor of params.survivors ?? []) {
    addIfValid(urls, survivor.modelUrl);
    addIfValid(urls, survivor.animationUrl);
  }

  for (const pieceId of CRITICAL_PIECE_IDS) {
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
