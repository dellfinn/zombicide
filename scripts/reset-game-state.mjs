import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const rootDir = process.cwd();
const stateDirs = [
  resolve(rootDir, "data/matches"),
  resolve(rootDir, "apps/server/data"),
  resolve(rootDir, ".data"),
];

let removed = 0;
for (const dir of stateDirs) {
  if (existsSync(dir)) {
    rmSync(dir, { recursive: true, force: true });
    console.log(`[reset] Removido diretório de estado do servidor: ${dir}`);
    removed += 1;
  }
}

if (removed === 0) {
  console.log("[reset] Nenhum arquivo de estado do servidor encontrado em disco.");
}

console.log("[reset] Para limpar todo o estado salvo no navegador (solo, salas e configurações):");
console.log("  • Dev:      http://localhost:5173/?reset=1");
console.log("  • Produção: http://localhost:3001/?reset=1");
