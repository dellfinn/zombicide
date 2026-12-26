import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { tracks as gameplayTracks } from "../audio/catalog.ts";
import {
  HOME_SOUNDTRACK_PLAYLIST,
  HOME_UI_SFX_FILES,
  HomeAudioEngine,
  computeHomeAudioGains,
  getNextHomeTrackIndex,
  type HomeAudioSnapshot,
} from "../audio/homeAudio.ts";
import {
  HOME_CHRONICLES,
  HOME_HERO_SHOWCASE,
  computeParallaxOffset,
  resolveHomeAtmosphereBudget,
} from "../visual/home/homeContent.ts";

describe("Menu Principal cinematográfico — áudio e apresentação", () => {
  it("referencia apenas arquivos de áudio existentes em public/audio e usa trilhas exclusivas do menu", () => {
    const audioDir = fileURLToPath(new URL("../../public/audio/", import.meta.url));
    const gameplayMusicFiles = new Set<string>(Object.values(gameplayTracks).flat());
    assert.ok(HOME_SOUNDTRACK_PLAYLIST.length >= 4);
    for (const track of HOME_SOUNDTRACK_PLAYLIST) {
      assert.equal(
        existsSync(`${audioDir}${track.file}`),
        true,
        `Faixa ausente em public/audio: ${track.file}`,
      );
      assert.equal(
        gameplayMusicFiles.has(track.file),
        false,
        `Faixa do menu não deve reutilizar música da partida: ${track.file}`,
      );
    }
    for (const [kind, files] of Object.entries(HOME_UI_SFX_FILES)) {
      assert.ok(files.length > 0, `Categoria SFX vazia: ${kind}`);
      for (const file of files) {
        assert.equal(
          existsSync(`${audioDir}${file}`),
          true,
          `SFX ausente em public/audio (${kind}): ${file}`,
        );
      }
    }
  });

  it("calcula ganhos de música, ambiência e SFX com clamp e mudo", () => {
    assert.deepEqual(
      computeHomeAudioGains({
        masterVolume: 80,
        musicVolume: 70,
        sfxVolume: 90,
        enabled: false,
      }),
      { music: 0, ambience: 0, sfx: 0 },
    );

    const active = computeHomeAudioGains({
      masterVolume: 100,
      musicVolume: 100,
      sfxVolume: 100,
      enabled: true,
    });
    assert.ok(active.music > 0 && active.music <= 1);
    assert.ok(active.ambience > 0 && active.ambience <= 1);
    assert.ok(active.sfx > 0 && active.sfx <= 1);

    const clamped = computeHomeAudioGains({
      masterVolume: 250,
      musicVolume: -30,
      sfxVolume: Number.NaN,
      enabled: true,
    });
    assert.equal(clamped.music, 0);
    assert.equal(clamped.sfx, 0);
    assert.equal(clamped.ambience, 0);
  });

  it("cicla a playlist da trilha sonora sem estourar limites", () => {
    const total = HOME_SOUNDTRACK_PLAYLIST.length;
    assert.equal(getNextHomeTrackIndex(0, total), 1);
    assert.equal(getNextHomeTrackIndex(total - 1, total), 0);
    assert.equal(getNextHomeTrackIndex(-1, total), 0);
    assert.equal(getNextHomeTrackIndex(Number.NaN, total), 1);
  });

  it("mantém HomeAudioEngine silencioso em ambiente automatizado e permite troca de faixa", () => {
    const snapshots: HomeAudioSnapshot[] = [];
    const engine = new HomeAudioEngine(
      (snapshot) => {
        snapshots.push(snapshot);
      },
      { masterVolume: 75, musicVolume: 60, sfxVolume: 85 },
      true,
      true,
    );

    engine.start();
    assert.equal(engine.getSnapshot().enabled, false);
    assert.equal(engine.getSnapshot().track.id, HOME_SOUNDTRACK_PLAYLIST[0].id);

    engine.setEnabled(true);
    assert.equal(engine.getSnapshot().enabled, false);

    const next = engine.nextTrack();
    assert.equal(next.id, HOME_SOUNDTRACK_PLAYLIST[1].id);
    assert.equal(engine.getSnapshot().trackIndex, 1);

    engine.setVolumes({ masterVolume: 50, musicVolume: 40, sfxVolume: 60 });
    engine.playUiSfx("hover");
    engine.playUiSfx("primary");
    engine.setHidden(true);
    engine.setHidden(false);
    engine.dispose();

    assert.ok(snapshots.length >= 2);
  });

  it("expõe os 6 heróis canônicos e crônicas válidas para a apresentação", () => {
    assert.equal(HOME_HERO_SHOWCASE.length, 6);
    const ids = new Set(HOME_HERO_SHOWCASE.map((h) => h.id));
    for (const expected of ["clovis", "baldric", "silas", "nelly", "samson", "ann"] as const) {
      assert.equal(ids.has(expected), true);
    }
    assert.ok(HOME_CHRONICLES.length >= 3);
    for (const entry of HOME_CHRONICLES) {
      assert.ok(entry.chapter.length > 0);
      assert.ok(entry.quote.length > 10);
    }
  });

  it("escala orçamento de partículas por qualidade gráfica e respeita movimento reduzido", () => {
    const low = resolveHomeAtmosphereBudget("low", false);
    const med = resolveHomeAtmosphereBudget("medium", false);
    const high = resolveHomeAtmosphereBudget("high", false);
    const reduced = resolveHomeAtmosphereBudget("high", true);

    assert.ok(low.emberCount < med.emberCount && med.emberCount < high.emberCount);
    assert.equal(high.enableMotion, true);
    assert.equal(high.enableParallax, true);
    assert.equal(reduced.enableMotion, false);
    assert.equal(reduced.enableParallax, false);
  });

  it("calcula parallax normalizado entre -1 e 1 e zera quando desativado", () => {
    assert.deepEqual(computeParallaxOffset(720, 450, 1440, 900, true), { x: 0, y: 0 });
    assert.deepEqual(computeParallaxOffset(1440, 900, 1440, 900, true), { x: 1, y: 1 });
    assert.deepEqual(computeParallaxOffset(0, 0, 1440, 900, true), { x: -1, y: -1 });
    assert.deepEqual(computeParallaxOffset(100, 100, 1440, 900, false), { x: 0, y: 0 });
    assert.deepEqual(computeParallaxOffset(100, 100, 0, 0, true), { x: 0, y: 0 });
  });

  it("regressão de performance: não utiliza backdrop-filter blur no CSS do Menu Principal", () => {
    const css = readFileSync(
      fileURLToPath(new URL("../visual/home/HomeScreen.module.css", import.meta.url)),
      "utf8",
    );
    assert.equal(/backdrop-filter\s*:/i.test(css), false);
  });
});
