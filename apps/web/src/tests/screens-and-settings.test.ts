import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_STORAGE_KEY,
  loadGameSettings,
  saveGameSettings,
  type SettingsStorageLike,
} from "../gameSettings.ts";

function createMemoryStorage(): SettingsStorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

test("loadGameSettings preenche novos campos de áudio e gráficos para saves antigos", () => {
  const storage = createMemoryStorage();
  storage.setItem(
    GAME_SETTINGS_STORAGE_KEY,
    JSON.stringify({ autoEndTurnWhenOutOfActions: false }),
  );

  const loaded = loadGameSettings(storage);
  assert.equal(loaded.autoEndTurnWhenOutOfActions, false);
  assert.equal(loaded.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume);
  assert.equal(loaded.musicVolume, DEFAULT_GAME_SETTINGS.musicVolume);
  assert.equal(loaded.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume);
  assert.equal(loaded.graphicsQuality, DEFAULT_GAME_SETTINGS.graphicsQuality);
  assert.equal(loaded.shadowsEnabled, DEFAULT_GAME_SETTINGS.shadowsEnabled);
});

test("saveGameSettings e loadGameSettings persistem volumes, qualidade e sombras com clamp", () => {
  const storage = createMemoryStorage();
  saveGameSettings(
    {
      autoEndTurnWhenOutOfActions: true,
      masterVolume: 40,
      musicVolume: 25,
      sfxVolume: 90,
      graphicsQuality: "medium",
      shadowsEnabled: false,
    },
    storage,
  );

  const loaded = loadGameSettings(storage);
  assert.equal(loaded.masterVolume, 40);
  assert.equal(loaded.musicVolume, 25);
  assert.equal(loaded.sfxVolume, 90);
  assert.equal(loaded.graphicsQuality, "medium");
  assert.equal(loaded.shadowsEnabled, false);

  // Valores fora do intervalo são normalizados entre 0 e 100
  storage.setItem(
    GAME_SETTINGS_STORAGE_KEY,
    JSON.stringify({
      autoEndTurnWhenOutOfActions: true,
      masterVolume: 180,
      musicVolume: -15,
      graphicsQuality: "ultra-invalido",
    }),
  );
  const clamped = loadGameSettings(storage);
  assert.equal(clamped.masterVolume, 100);
  assert.equal(clamped.musicVolume, 0);
  assert.equal(clamped.graphicsQuality, DEFAULT_GAME_SETTINGS.graphicsQuality);
});
