import { expect, test, type Page } from "@playwright/test";
import { cueFiles, tracks } from "../apps/web/src/audio/catalog";

declare global {
  interface Window {
    audioCalls?: string[];
    audioPlayers?: HTMLMediaElement[];
  }
}

async function startMatch(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Iniciar Partida Solo" }).click();
}

async function installAudioCallSpy(page: Page) {
  await page.addInitScript(() => {
    const calls: string[] = [];
    window.audioCalls = calls;
    const playDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play");
    const originalPlay: unknown = playDesc?.value;
    HTMLMediaElement.prototype.play = function () {
      const source = this.currentSrc !== "" ? this.currentSrc : this.src;
      calls.push(source);
      if (typeof originalPlay === "function") {
        const result: unknown = Reflect.apply(originalPlay, this, []);
        if (result instanceof Promise) return result;
      }
      return Promise.resolve();
    };
  });
}

const getAudioCalls = (page: Page) => page.evaluate(() => window.audioCalls ?? []);

test("distribui todos os arquivos do catálogo de áudio", async ({ request }) => {
  const filenames = [...new Set([...Object.values(cueFiles), ...Object.values(tracks)].flat())];
  const responses = await Promise.all(filenames.map((f) => request.head(`/audio/${f}`)));
  for (const [index, response] of responses.entries()) {
    expect(response.ok(), filenames[index]).toBeTruthy();
    expect(response.headers()["content-type"], filenames[index]).toMatch(/^audio\//);
    expect(Number(response.headers()["content-length"]), filenames[index]).toBeGreaterThan(0);
  }
});

test("decodifica gravações de armas, equipamento e criaturas no navegador", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const files = [
    ...cueFiles.sword,
    ...cueFiles.axe,
    ...cueFiles.dagger,
    ...cueFiles.bow,
    ...cueFiles.crossbow,
    ...cueFiles.equipment,
    ...tracks.necromancy,
    ...tracks.abomination,
  ];
  const decoded = await page.evaluate(async (names: string[]) => {
    const context = new AudioContext();
    try {
      return await Promise.all(
        names.map(async (name) => {
          const response = await fetch(`/audio/${name}`);
          if (!response.ok) throw new Error(`Falha ao carregar ${name}: ${response.status}`);
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          return { name, duration: buffer.duration };
        }),
      );
    } finally {
      await context.close();
    }
  }, files);
  expect(decoded).toHaveLength(files.length);
  for (const clip of decoded) expect(clip.duration, clip.name).toBeGreaterThan(0);
});

test("áudio acompanha ações confirmadas e respeita o silêncio", async ({ page }) => {
  await installAudioCallSpy(page);
  await startMatch(page);
  const calls = () => getAudioCalls(page);
  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: /Clovis — Turno ativo · 2 PA/ })).toBeVisible();
  expect(await calls()).toEqual([]);

  await page.getByRole("button", { name: "Ativar áudio" }).click();
  await expect(page.getByRole("button", { name: "Silenciar áudio" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("m");
  await expect.poll(calls).toContainEqual(expect.stringContaining("/audio/footstep.ogg"));
  await page.keyboard.press("m");
  await expect.poll(calls).toContainEqual(expect.stringContaining("/audio/footstep-alt.ogg"));
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Silenciar áudio" }).click();
  const count = (await calls()).length;
  await page.getByRole("button", { name: "ENCERRAR TURNO (Enter)" }).click();
  expect(await calls()).toHaveLength(count);
});

test("avança para outra música da mesma situação ao terminar", async ({ page }) => {
  await page.addInitScript(() => {
    const players: HTMLMediaElement[] = [];
    window.audioPlayers = players;
    const playDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play");
    const originalPlay: unknown = playDesc?.value;
    HTMLMediaElement.prototype.play = function () {
      players.push(this);
      if (typeof originalPlay === "function") {
        const result: unknown = Reflect.apply(originalPlay, this, []);
        if (result instanceof Promise) return result;
      }
      return Promise.resolve();
    };
  });
  await startMatch(page);
  await page.getByRole("button", { name: "Ativar áudio" }).click();
  const musicSources = () => page.evaluate(() => (window.audioPlayers ?? []).map((p) => p.src));
  expect(await musicSources()).toHaveLength(1);
  await page.waitForFunction(() => {
    const players = window.audioPlayers ?? [];
    return Number.isFinite(players[0]?.duration) && players[0].duration > 1;
  });
  await page.evaluate(() => {
    const first = (window.audioPlayers ?? []).at(0);
    if (first !== undefined) first.currentTime = first.duration - 0.1;
  });
  await expect.poll(musicSources, { timeout: 15_000 }).toHaveLength(2);
  const next = await musicSources();
  expect(next[1]).not.toBe(next[0]);
});

test("buscas e fim de turno produzem apenas efeitos de ações aceitas", async ({ page }) => {
  await installAudioCallSpy(page);
  await startMatch(page);
  await page.getByRole("button", { name: "Ativar áudio" }).click();
  const calls = () => getAudioCalls(page);
  await page.getByRole("button", { name: "ATACAR", exact: true }).click();
  expect((await calls()).filter((src) => src.includes("/audio/melee"))).toHaveLength(0);
  await page.getByRole("button", { name: "BUSCAR", exact: true }).click();
  await page.getByRole("button", { name: "BUSCAR", exact: true }).click();
  await expect.poll(calls).toContainEqual(expect.stringContaining("/audio/card.ogg"));
  await expect.poll(calls).toContainEqual(expect.stringContaining("/audio/card-alt.ogg"));
  await expect.poll(calls).toContainEqual(expect.stringContaining("/audio/equipment-cloth.wav"));
  await page.getByRole("button", { name: "ENCERRAR TURNO (Enter)" }).click();
  await expect.poll(calls).toContainEqual(expect.stringContaining("/audio/turn.ogg"));
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("desequipar item confirmado produz efeito de equipamento", async ({ page }) => {
  await installAudioCallSpy(page);
  await startMatch(page);
  await page.getByRole("button", { name: "Ativar áudio" }).click();
  await page.getByRole("button", { name: /^Espada Curta/ }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: /Clovis — Turno ativo · 2 PA/ })).toBeVisible();
  await expect
    .poll(() => getAudioCalls(page))
    .toContainEqual(expect.stringContaining("/audio/equipment-cloth.wav"));
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("pausa na aba oculta sem reproduzir efeitos atrasados ao retornar", async ({ page }) => {
  await installAudioCallSpy(page);
  await startMatch(page);
  await page.getByRole("button", { name: "Ativar áudio" }).click();
  const calls = () => getAudioCalls(page);
  await expect.poll(calls).toHaveLength(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.getByRole("button", { name: "BUSCAR", exact: true }).click();
  expect(await calls()).toHaveLength(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(calls).toHaveLength(2);
  expect((await calls())[1]).toBe((await calls())[0]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("controles de áudio funcionam em tela estreita", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startMatch(page);
  await page.getByRole("button", { name: "Ativar áudio" }).click({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Silenciar áudio" })).toBeVisible();
  await page.getByLabel("Volume do áudio").fill("0.2");
  await expect(page.getByLabel("Volume do áudio")).toHaveValue("0.2");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
