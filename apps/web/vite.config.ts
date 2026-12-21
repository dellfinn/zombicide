import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const rootDir = path.resolve(import.meta.dirname, "../..");
const previewsDir = path.join(rootDir, "previews");

const ACTIVE_PREVIEW_CATEGORIES = [
  "herois",
  "inimigos",
  "variantes",
  "animacoes",
  "pecas",
  "equipamentos",
  "cenario",
] as const;

const MIME_BY_EXT: Readonly<Record<string, string>> = {
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".js": "application/javascript; charset=utf-8",
  ".wasm": "application/wasm",
};

const DRACO_DECODER_DIR = path.join(rootDir, "node_modules/three/examples/jsm/libs/draco/gltf");

const DRACO_DECODER_FILES = [
  "draco_decoder.js",
  "draco_decoder.wasm",
  "draco_wasm_wrapper.js",
] as const;

const DRACO_DECODER_FILE_SET: ReadonlySet<string> = new Set(DRACO_DECODER_FILES);

interface ClientLogPayload {
  level?: string;
  message?: string;
  stack?: string;
  componentStack?: string;
  timestamp?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseClientLogPayload(raw: string): ClientLogPayload | null {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) return null;
  return {
    level: typeof parsed.level === "string" ? parsed.level : undefined,
    message: typeof parsed.message === "string" ? parsed.message : undefined,
    stack: typeof parsed.stack === "string" ? parsed.stack : undefined,
    componentStack: typeof parsed.componentStack === "string" ? parsed.componentStack : undefined,
    timestamp: typeof parsed.timestamp === "string" ? parsed.timestamp : undefined,
  };
}

function copyDracoDecoders(outDir: string): void {
  if (!fs.existsSync(DRACO_DECODER_DIR)) return;
  const dstDir = path.join(outDir, "draco");
  fs.mkdirSync(dstDir, { recursive: true });
  for (const filename of DRACO_DECODER_FILES) {
    const src = path.join(DRACO_DECODER_DIR, filename);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dstDir, filename));
    }
  }
}

function tryServeDracoFile(
  rawUrl: string | undefined,
  resolvedBase: string,
  res: { setHeader: (k: string, v: string) => void } & NodeJS.WritableStream,
): boolean {
  if (rawUrl === undefined || rawUrl === "") return false;
  const prefix = `${resolvedBase}draco/`;
  if (!rawUrl.startsWith(prefix)) return false;
  const relPath = decodeURIComponent(rawUrl.slice(prefix.length));
  if (!DRACO_DECODER_FILE_SET.has(relPath)) return false;
  const absPath = path.resolve(DRACO_DECODER_DIR, relPath);
  if (!absPath.startsWith(DRACO_DECODER_DIR + path.sep) || !fs.existsSync(absPath)) return false;
  const stat = fs.statSync(absPath);
  if (!stat.isFile()) return false;
  const ext = path.extname(absPath).toLowerCase();
  res.setHeader("Content-Type", MIME_BY_EXT[ext] ?? "application/octet-stream");
  res.setHeader("Content-Length", String(stat.size));
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  fs.createReadStream(absPath).pipe(res);
  return true;
}

function serveDracoDecodersPlugin(): Plugin {
  let resolvedOutDir = path.resolve(import.meta.dirname, "dist");
  let resolvedBase = "/";

  return {
    name: "vigilia-draco-decoders",
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
      resolvedBase = config.base.endsWith("/") ? config.base : `${config.base}/`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next): void => {
        if (!tryServeDracoFile(req.url?.split("?")[0], resolvedBase, res)) {
          next();
        }
      });
    },
    closeBundle() {
      copyDracoDecoders(resolvedOutDir);
    },
  };
}

function copyActivePreviewGlbs(outDir: string): void {
  if (!fs.existsSync(previewsDir)) return;
  for (const category of ACTIVE_PREVIEW_CATEGORIES) {
    const srcDir = path.join(previewsDir, category);
    if (!fs.existsSync(srcDir)) continue;
    const dstDir = path.join(outDir, "previews", category);
    fs.mkdirSync(dstDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".glb")) continue;
      fs.copyFileSync(path.join(srcDir, entry.name), path.join(dstDir, entry.name));
    }
  }
}

function servePreviewsPlugin(): Plugin {
  let resolvedOutDir = path.resolve(import.meta.dirname, "dist");
  let resolvedBase = "/";

  return {
    name: "vigilia-previews-assets",
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
      resolvedBase = config.base.endsWith("/") ? config.base : `${config.base}/`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next): void => {
        const rawUrl = req.url?.split("?")[0];
        if (rawUrl === undefined || rawUrl === "") {
          next();
          return;
        }
        const prefix = `${resolvedBase}previews/`;
        if (!rawUrl.startsWith(prefix)) {
          next();
          return;
        }

        const relPath = decodeURIComponent(rawUrl.slice(prefix.length));
        const absPath = path.resolve(previewsDir, relPath);
        if (!absPath.startsWith(previewsDir + path.sep) || !fs.existsSync(absPath)) {
          next();
          return;
        }
        const stat = fs.statSync(absPath);
        if (!stat.isFile()) {
          next();
          return;
        }

        const ext = path.extname(absPath).toLowerCase();
        res.setHeader("Content-Type", MIME_BY_EXT[ext] ?? "application/octet-stream");
        res.setHeader("Content-Length", String(stat.size));
        res.setHeader("Cache-Control", "no-store, must-revalidate");
        fs.createReadStream(absPath).pipe(res);
      });
    },
    closeBundle() {
      copyActivePreviewGlbs(resolvedOutDir);
    },
  };
}

function clientLogBridgePlugin(): Plugin {
  return {
    name: "vigilia-client-log-bridge",
    configureServer(server) {
      server.middlewares.use("/__dev_log", (req, res, next): void => {
        if (req.method !== "POST") {
          next();
          return;
        }
        let raw = "";
        req.on("data", (chunk) => {
          raw += chunk;
          if (raw.length > 64_000) raw = raw.slice(0, 64_000);
        });
        req.on("end", () => {
          try {
            const payload = parseClientLogPayload(raw);
            if (payload !== null) {
              const tag = (payload.level ?? "info").toUpperCase();
              const time = payload.timestamp ?? new Date().toLocaleTimeString("pt-BR");
              const color =
                tag === "CRASH" || tag === "ERROR"
                  ? "\u001B[31m"
                  : tag === "WARN"
                    ? "\u001B[33m"
                    : tag === "NAV"
                      ? "\u001B[36m"
                      : "\u001B[32m";
              const reset = "\u001B[0m";
              console.log(`${color}[BROWSER ${tag} ${time}]${reset} ${payload.message ?? ""}`);
              if (payload.stack !== undefined && payload.stack.length > 0) {
                console.log(`${color}  stack:${reset}\n${payload.stack}`);
              }
              if (payload.componentStack !== undefined && payload.componentStack.length > 0) {
                console.log(`${color}  componentStack:${reset}${payload.componentStack}`);
              }
            }
          } catch {
            // Ignora payload malformado
          }
          res.statusCode = 204;
          res.end();
        });
      });
    },
  };
}

const DEBUG_DIR = path.join(rootDir, ".debug");
const DEBUG_LOG_FILE = path.join(DEBUG_DIR, "session.jsonl");
const MAX_DEBUG_LOG_BYTES = 2 * 1024 * 1024;
const KEEP_DEBUG_LOG_LINES = 1500;

function ensureDebugDir(): void {
  if (!fs.existsSync(DEBUG_DIR)) {
    fs.mkdirSync(DEBUG_DIR, { recursive: true });
  }
}

function appendFlightRecorderLine(rawBody: string): void {
  ensureDebugDir();
  const parsed: unknown = JSON.parse(rawBody);
  const line = isRecord(parsed)
    ? JSON.stringify({ ...parsed, serverTs: new Date().toISOString() })
    : JSON.stringify({ payload: parsed, serverTs: new Date().toISOString() });
  fs.appendFileSync(DEBUG_LOG_FILE, `${line}\n`, "utf8");

  const stat = fs.statSync(DEBUG_LOG_FILE);
  if (stat.size > MAX_DEBUG_LOG_BYTES) {
    const lines = fs.readFileSync(DEBUG_LOG_FILE, "utf8").split("\n").filter(Boolean);
    const trimmed = lines.slice(-KEEP_DEBUG_LOG_LINES).join("\n");
    fs.writeFileSync(DEBUG_LOG_FILE, `${trimmed}\n`, "utf8");
  }
}

function readRecentFlightRecorderEvents(limit: number): unknown[] {
  if (!fs.existsSync(DEBUG_LOG_FILE)) return [];
  const lines = fs.readFileSync(DEBUG_LOG_FILE, "utf8").split("\n").filter(Boolean);
  return lines.slice(-limit).map((line) => {
    try {
      return JSON.parse(line) as unknown;
    } catch {
      return { raw: line };
    }
  });
}

function flightRecorderPlugin(): Plugin {
  return {
    name: "vigilia-flight-recorder",
    configureServer(server) {
      server.middlewares.use("/__debug/event", (req, res, next): void => {
        if (req.method !== "POST") {
          next();
          return;
        }
        let raw = "";
        req.on("data", (chunk) => {
          raw += chunk;
          if (raw.length > 256_000) raw = raw.slice(0, 256_000);
        });
        req.on("end", () => {
          try {
            if (raw.length > 0) appendFlightRecorderLine(raw);
          } catch {
            // Ignora payload malformado
          }
          res.statusCode = 204;
          res.end();
        });
      });

      server.middlewares.use("/__debug/clear", (req, res, next): void => {
        if (req.method !== "POST") {
          next();
          return;
        }
        try {
          ensureDebugDir();
          const marker = JSON.stringify({
            seq: 0,
            ts: new Date().toISOString(),
            serverTs: new Date().toISOString(),
            kind: "session_start",
            summary: "Sessão de diagnóstico limpa",
          });
          fs.writeFileSync(DEBUG_LOG_FILE, `${marker}\n`, "utf8");
        } catch {
          // Ignora erro de disco em dev
        }
        res.statusCode = 204;
        res.end();
      });

      server.middlewares.use("/__debug/events", (req, res, next): void => {
        if (req.method !== "GET") {
          next();
          return;
        }
        const url = new URL(req.url ?? "/", "http://localhost");
        const rawLimit = Number(url.searchParams.get("limit") ?? "50");
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 50;
        const events = readRecentFlightRecorderEvents(limit);
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ count: events.length, events }, null, 2));
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    servePreviewsPlugin(),
    serveDracoDecodersPlugin(),
    clientLogBridgePlugin(),
    flightRecorderPlugin(),
  ],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        "preview-floor-catalog": path.resolve(import.meta.dirname, "preview-floor-catalog.html"),
      },
    },
  },
  server: {
    host: "0.0.0.0",
    fs: {
      allow: [rootDir],
    },
    watch: {
      ignored: ["**/node_modules/**", "**/dist/**", "**/.debug/**"],
    },
    proxy: {
      "/socket.io": {
        target: "http://localhost:3001",
        ws: true,
      },
    },
  },
});
