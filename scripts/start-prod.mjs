import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { freePorts } from "./free-ports.mjs";

const rootDir = process.cwd();
const webDist = resolve(rootDir, "apps/web/dist");
const serverDir = resolve(rootDir, "apps/server");
const port = process.env.PORT ?? "3000";
const origin = process.env.WEB_ORIGIN ?? `http://localhost:${port}`;

if (!existsSync(resolve(webDist, "index.html"))) {
  console.error("[prod] Build do frontend não encontrado em apps/web/dist.");
  console.error("[prod] Execute primeiro: bun run build (ou npm run build)");
  process.exit(1);
}

await freePorts([Number(port)]);

const serverTsx = resolve(serverDir, "node_modules/.bin/tsx");
const rootTsx = resolve(rootDir, "node_modules/.bin/tsx");
const tsxBin = existsSync(serverTsx) ? serverTsx : rootTsx;

console.log(`[prod] Servindo Vigília em modo produção: ${origin}`);
console.log(`[prod] Para começar do zero (limpar saves do navegador): ${origin}/?reset=1`);

const child = spawn(tsxBin, ["index.ts"], {
  cwd: serverDir,
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: port,
    WEB_DIST: webDist,
    WEB_ORIGIN: origin,
  },
});

child.on("error", (err) => {
  console.error("[prod] Falha ao iniciar servidor:", err instanceof Error ? err.message : err);
  process.exit(1);
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
