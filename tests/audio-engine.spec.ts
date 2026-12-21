import { expect, test } from "@playwright/test";

interface GameAudioLike {
  setEnabled(enabled: boolean): void;
  setMusic(track: string): void;
  setVolume(volume: number): void;
  emit(event: { type: string }): void;
  dispose(): void;
}

type GameAudioCtor = new (onError: (message: string) => void) => GameAudioLike;

interface FakeAudioInstance {
  readonly src: string;
  volume: number;
  paused: boolean;
  listeners: Record<string, () => void>;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: () => void): void;
}

test("preserva efeitos críticos quando as vozes estão ocupadas", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const modulePath = "/src/audio/useGameAudio.ts";
    function assertGameAudioModule(value: unknown): asserts value is { GameAudio: GameAudioCtor } {
      if (
        typeof value !== "object" ||
        value === null ||
        !("GameAudio" in value) ||
        typeof value.GameAudio !== "function"
      ) {
        throw new Error(`GameAudio não encontrado em ${modulePath}`);
      }
    }
    const mod: unknown = await import(/* @vite-ignore */ modulePath);
    assertGameAudioModule(mod);
    const instances: FakeAudioInstance[] = [];
    const original = window.Audio;
    function FakeAudio(src: string): FakeAudioInstance {
      const inst: FakeAudioInstance = {
        src,
        volume: 0,
        paused: false,
        listeners: {},
        play: () => Promise.resolve(),
        pause() {
          inst.paused = true;
        },
        addEventListener(type, listener) {
          inst.listeners[type] = listener;
        },
      };
      instances.push(inst);
      return inst;
    }
    Object.defineProperty(window, "Audio", { configurable: true, value: FakeAudio });
    try {
      const audio = new mod.GameAudio((msg: string) => {
        throw new Error(msg);
      });
      audio.setEnabled(true);
      for (const type of ["move", "door", "search", "turn"] as const) {
        audio.emit({ type });
        audio.emit({ type });
        audio.emit({ type });
      }
      const countBefore = instances.length;
      audio.emit({ type: "injury" });
      const summary = {
        countBefore,
        countAfter: instances.length,
        stopped: instances.filter((i) => i.paused).map((i) => i.src),
        last: instances.at(-1)?.src,
      };
      audio.dispose();
      return summary;
    } finally {
      Object.defineProperty(window, "Audio", { configurable: true, value: original });
    }
  });
  expect(result.countBefore).toBe(8);
  expect(result.countAfter).toBe(9);
  expect(result.stopped).toHaveLength(1);
  expect(result.stopped[0]).toContain("footstep");
  expect(result.last).toContain("impact");
});

test("reduz a música durante dano crítico e restaura ao terminar", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const modulePath = "/src/audio/useGameAudio.ts";
    function assertGameAudioModule(value: unknown): asserts value is { GameAudio: GameAudioCtor } {
      if (
        typeof value !== "object" ||
        value === null ||
        !("GameAudio" in value) ||
        typeof value.GameAudio !== "function"
      ) {
        throw new Error(`GameAudio não encontrado em ${modulePath}`);
      }
    }
    const mod: unknown = await import(/* @vite-ignore */ modulePath);
    assertGameAudioModule(mod);
    const players: FakeAudioInstance[] = [];
    function FakeAudio(src: string): FakeAudioInstance {
      const inst: FakeAudioInstance = {
        src,
        volume: 0,
        paused: false,
        listeners: {},
        play: () => Promise.resolve(),
        pause() {},
        addEventListener(type, listener) {
          inst.listeners[type] = listener;
        },
      };
      players.push(inst);
      return inst;
    }
    const original = window.Audio;
    Object.defineProperty(window, "Audio", { configurable: true, value: FakeAudio });
    try {
      const audio = new mod.GameAudio((msg: string) => {
        throw new Error(msg);
      });
      audio.setMusic("exploration");
      audio.setEnabled(true);
      const music = players[0];
      const initial = music.volume;
      audio.emit({ type: "injury" });
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 350);
      });
      const ducked = music.volume;
      players[1].listeners.ended();
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 350);
      });
      const restored = music.volume;
      audio.dispose();
      return { initial, ducked, restored };
    } finally {
      Object.defineProperty(window, "Audio", { configurable: true, value: original });
    }
  });
  expect(result.initial).toBeGreaterThan(0);
  expect(result.ducked).toBeLessThan(result.initial);
  expect(result.restored).toBeCloseTo(result.initial);
});

test("mantém atenuação em efeitos sobrepostos e transição, e limpa ao silenciar", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const modulePath = "/src/audio/useGameAudio.ts";
    function assertGameAudioModule(value: unknown): asserts value is { GameAudio: GameAudioCtor } {
      if (
        typeof value !== "object" ||
        value === null ||
        !("GameAudio" in value) ||
        typeof value.GameAudio !== "function"
      ) {
        throw new Error(`GameAudio não encontrado em ${modulePath}`);
      }
    }
    const mod: unknown = await import(/* @vite-ignore */ modulePath);
    assertGameAudioModule(mod);
    const players: FakeAudioInstance[] = [];
    function FakeAudio(src: string): FakeAudioInstance {
      const inst: FakeAudioInstance = {
        src,
        volume: 0,
        paused: false,
        listeners: {},
        play: () => Promise.resolve(),
        pause() {},
        addEventListener(type, listener) {
          inst.listeners[type] = listener;
        },
      };
      players.push(inst);
      return inst;
    }
    const original = window.Audio;
    Object.defineProperty(window, "Audio", { configurable: true, value: FakeAudio });
    try {
      const audio = new mod.GameAudio((msg: string) => {
        throw new Error(msg);
      });
      audio.setMusic("exploration");
      audio.setEnabled(true);
      audio.emit({ type: "injury" });
      audio.emit({ type: "objective" });
      audio.setMusic("tension");
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 1200);
      });
      audio.setVolume(0.8);
      const duringTransition = players[3].volume;
      players[1].listeners.ended();
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 300);
      });
      const remaining = players[3].volume;
      audio.setEnabled(false);
      audio.setEnabled(true);
      const unmuted = players[3].volume;
      audio.dispose();
      return { duringTransition, remaining, unmuted };
    } finally {
      Object.defineProperty(window, "Audio", { configurable: true, value: original });
    }
  });
  expect(result.duringTransition).toBeCloseTo(0.8 * 0.3 * 0.45);
  expect(result.remaining).toBeCloseTo(result.duringTransition);
  expect(result.unmuted).toBeCloseTo(0.8 * 0.3);
});
