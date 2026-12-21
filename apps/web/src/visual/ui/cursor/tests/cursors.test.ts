import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GAME_CURSORS,
  GAME_CURSOR_LIST,
  buildCursorCssValue,
  resolveGameCursor,
} from "../cursors.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC_CURSORS_DIR = resolve(__dirname, "../../../../..", "public", "cursors");
const CURSOR_CSS_PATH = resolve(__dirname, "..", "gameCursor.css");

test("todos os 5 arquivos SVG de cursor existem, são válidos e respeitam limites de navegador", () => {
  assert.equal(GAME_CURSOR_LIST.length, 5);

  for (const spec of GAME_CURSOR_LIST) {
    const filePath = resolve(PUBLIC_CURSORS_DIR, spec.filename);
    assert.equal(fs.existsSync(filePath), true, `SVG ausente: ${filePath}`);

    const sizeBytes = fs.statSync(filePath).size;
    assert.ok(sizeBytes > 10_000, `${spec.filename} parece incompleto (${sizeBytes} bytes)`);
    assert.ok(
      sizeBytes < 450_000,
      `${spec.filename} grande demais para cursor (${sizeBytes} bytes)`,
    );

    const content = fs.readFileSync(filePath, "utf8");
    assert.match(
      content,
      /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/,
      `${spec.filename} sem namespace SVG`,
    );
    assert.match(content, /\bwidth="32"/, `${spec.filename} deve declarar width="32"`);
    assert.match(content, /\bheight="32"/, `${spec.filename} deve declarar height="32"`);
    assert.match(
      content,
      /\bviewBox="0 0 256 256"/,
      `${spec.filename} deve usar viewBox="0 0 256 256"`,
    );
    assert.equal(
      content.includes("<image"),
      false,
      `${spec.filename} deve ser 100% vetorial (sem <image>)`,
    );
    assert.match(content, /<\/svg>\s*$/, `${spec.filename} não fecha tag </svg>`);

    assert.ok(
      spec.hotspotX >= 0 && spec.hotspotX < 32 && spec.hotspotY >= 0 && spec.hotspotY < 32,
      `Hotspot fora da área 32x32 em ${spec.kind}: (${spec.hotspotX}, ${spec.hotspotY})`,
    );
  }
});

test("buildCursorCssValue monta URL, hotspot e fallback corretamente", () => {
  assert.equal(buildCursorCssValue("default"), 'url("/cursors/cursor-default.svg") 3 2, auto');
  assert.equal(buildCursorCssValue("pointer"), 'url("/cursors/cursor-pointer.svg") 3 3, pointer');
  assert.equal(buildCursorCssValue("grab"), 'url("/cursors/cursor-grab.svg") 16 16, grab');
  assert.equal(buildCursorCssValue("attack"), 'url("/cursors/cursor-attack.svg") 3 2, crosshair');
  assert.equal(
    buildCursorCssValue("disabled"),
    'url("/cursors/cursor-disabled.svg") 16 16, not-allowed',
  );
  assert.equal(
    buildCursorCssValue("attack", "/vigilia/"),
    'url("/vigilia/cursors/cursor-attack.svg") 3 2, crosshair',
  );
});

test("resolveGameCursor respeita a prioridade contextual de estados do jogo", () => {
  assert.equal(resolveGameCursor({}), "default");
  assert.equal(resolveGameCursor({ isInteractive: true }), "pointer");
  assert.equal(resolveGameCursor({ hasTargetedEnemy: true, isInteractive: true }), "attack");
  assert.equal(
    resolveGameCursor({ isDraggingBoard: true, hasTargetedEnemy: true, isInteractive: true }),
    "grab",
  );
  assert.equal(
    resolveGameCursor({ isDisabled: true, isDraggingBoard: true, hasTargetedEnemy: true }),
    "disabled",
  );
});

test("gameCursor.css declara todas as variáveis CSS e referencia os 5 SVGs com fallback", () => {
  const css = fs.readFileSync(CURSOR_CSS_PATH, "utf8");
  for (const spec of Object.values(GAME_CURSORS)) {
    assert.ok(css.includes(spec.cssVar), `Variável ausente no CSS: ${spec.cssVar}`);
    assert.ok(css.includes(spec.publicPath), `Caminho SVG ausente no CSS: ${spec.publicPath}`);
    assert.ok(
      css.includes(`${spec.hotspotX} ${spec.hotspotY}, ${spec.fallback}`),
      `Hotspot/fallback ausente no CSS para ${spec.kind}`,
    );
  }
});
