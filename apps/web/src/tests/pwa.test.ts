import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  canRegisterServiceWorker,
  resolvePwaCacheStrategy,
  shouldBypassPwaCache,
} from "../pwa/registerPwa.ts";

const webRoot = fileURLToPath(new URL("../..", import.meta.url));
const publicDir = path.join(webRoot, "public");

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface WebManifest {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  orientation?: string;
  background_color: string;
  theme_color: string;
  icons: ManifestIcon[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function expectString(value: unknown, field: string): string {
  assert.equal(typeof value, "string", `Campo ${field} deve ser string`);
  if (typeof value !== "string") {
    throw new TypeError(`Campo ${field} deve ser string`);
  }
  return value;
}

function parseManifestIcon(value: unknown): ManifestIcon {
  assert.ok(isRecord(value), "Ícone do manifest deve ser um objeto");
  const purpose = typeof value.purpose === "string" ? value.purpose : undefined;
  return {
    src: expectString(value.src, "icon.src"),
    sizes: expectString(value.sizes, "icon.sizes"),
    type: expectString(value.type, "icon.type"),
    ...(purpose !== undefined ? { purpose } : {}),
  };
}

function parseManifest(raw: string): WebManifest {
  const parsed: unknown = JSON.parse(raw);
  assert.ok(isRecord(parsed), "Manifest deve ser um objeto JSON");
  assert.ok(Array.isArray(parsed.icons), "Manifest deve conter lista de ícones");
  const orientation = typeof parsed.orientation === "string" ? parsed.orientation : undefined;
  return {
    id: expectString(parsed.id, "id"),
    name: expectString(parsed.name, "name"),
    short_name: expectString(parsed.short_name, "short_name"),
    start_url: expectString(parsed.start_url, "start_url"),
    scope: expectString(parsed.scope, "scope"),
    display: expectString(parsed.display, "display"),
    ...(orientation !== undefined ? { orientation } : {}),
    background_color: expectString(parsed.background_color, "background_color"),
    theme_color: expectString(parsed.theme_color, "theme_color"),
    icons: parsed.icons.map((item) => parseManifestIcon(item)),
  };
}

test("manifest.webmanifest possui metadados válidos e todos os ícones existem", () => {
  const manifestPath = path.join(publicDir, "manifest.webmanifest");
  assert.equal(fs.existsSync(manifestPath), true);

  const manifest = parseManifest(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.name, "Vigília de Cinzas");
  assert.equal(manifest.short_name, "Vigília");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, "landscape");
  assert.equal(manifest.theme_color, "#111617");
  assert.ok(manifest.icons.length >= 3);

  const has192 = manifest.icons.some((icon) => icon.sizes === "192x192");
  const has512 = manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "any");
  const hasMaskable = manifest.icons.some(
    (icon) => icon.sizes === "512x512" && icon.purpose === "maskable",
  );
  assert.equal(has192, true);
  assert.equal(has512, true);
  assert.equal(hasMaskable, true);

  for (const icon of manifest.icons) {
    const iconPath = path.join(publicDir, icon.src.replace(/^\//, ""));
    assert.equal(fs.existsSync(iconPath), true, `Ícone ausente: ${icon.src}`);
    const stat = fs.statSync(iconPath);
    assert.ok(stat.size > 0, `Ícone vazio: ${icon.src}`);
  }
});

test("index.html declara manifest, ícones, viewport-fit e meta tags de app web", () => {
  const html = fs.readFileSync(path.join(webRoot, "index.html"), "utf8");
  assert.match(html, /rel="manifest"\s+href="\/manifest\.webmanifest"/);
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /name="theme-color"\s+content="#111617"/);
  assert.match(html, /name="mobile-web-app-capable"\s+content="yes"/);
  assert.match(html, /rel="apple-touch-icon".*\/icons\/apple-touch-icon\.png/);
  assert.match(html, /rel="icon".*\/icons\/icon-192\.png/);
});

test("sw.js existe e ignora rotas em tempo real, áudio/Range e internas de desenvolvimento", () => {
  const swPath = path.join(publicDir, "sw.js");
  assert.equal(fs.existsSync(swPath), true);
  const sw = fs.readFileSync(swPath, "utf8");
  assert.match(sw, /"\/socket\.io"/);
  assert.match(sw, /"\/audio\/"/);
  assert.match(sw, /"\/__debug"/);
  assert.match(sw, /"\/__dev_log"/);
  assert.match(sw, /"\/health"/);
  assert.match(sw, /request\.headers\.has\("range"\)/);
  assert.match(sw, /response\.status !== 200/);
  assert.match(sw, /caches\.delete/);
});

test("shouldBypassPwaCache e resolvePwaCacheStrategy protegem Socket.IO, áudio e dev server", () => {
  assert.equal(shouldBypassPwaCache("/socket.io/?EIO=4&transport=websocket"), true);
  assert.equal(shouldBypassPwaCache("/audio/exploration.mp3"), true);
  assert.equal(shouldBypassPwaCache("/audio/footstep.ogg"), true);
  assert.equal(shouldBypassPwaCache("/__debug/events"), true);
  assert.equal(shouldBypassPwaCache("/__dev_log"), true);
  assert.equal(shouldBypassPwaCache("/health"), true);
  assert.equal(shouldBypassPwaCache("/@vite/client"), true);
  assert.equal(shouldBypassPwaCache("/src/main.tsx"), true);
  assert.equal(shouldBypassPwaCache("/assets/index-abc123.js"), false);

  assert.equal(resolvePwaCacheStrategy("/socket.io/", false), "bypass");
  assert.equal(resolvePwaCacheStrategy("/audio/battle.mp3", false), "bypass");
  assert.equal(resolvePwaCacheStrategy("/assets/index-abc123.js", false), "cache-first");
  assert.equal(resolvePwaCacheStrategy("/draco/draco_decoder.wasm", false), "cache-first");
  assert.equal(resolvePwaCacheStrategy("/icons/icon-192.png", false), "cache-first");
  assert.equal(resolvePwaCacheStrategy("/manifest.webmanifest", false), "cache-first");
  assert.equal(resolvePwaCacheStrategy("/previews/herois/ann.glb", false), "network-first");
  assert.equal(resolvePwaCacheStrategy("/partida/solo/cenario/4/rodada/1", true), "network-first");
});

test("canRegisterServiceWorker aceita contexto seguro ou localhost e recusa HTTP de LAN", () => {
  assert.deepEqual(
    canRegisterServiceWorker({
      hasServiceWorker: true,
      isSecureContext: true,
      hostname: "192.168.0.10",
    }),
    { ok: true },
  );
  assert.deepEqual(
    canRegisterServiceWorker({
      hasServiceWorker: true,
      isSecureContext: false,
      hostname: "localhost",
    }),
    { ok: true },
  );
  const lanHttp = canRegisterServiceWorker({
    hasServiceWorker: true,
    isSecureContext: false,
    hostname: "192.168.0.10",
  });
  assert.equal(lanHttp.ok, false);
  assert.match(lanHttp.reason ?? "", /unsafely-treat-insecure-origin-as-secure/);

  const noSw = canRegisterServiceWorker({
    hasServiceWorker: false,
    isSecureContext: true,
    hostname: "localhost",
  });
  assert.equal(noSw.ok, false);
});
