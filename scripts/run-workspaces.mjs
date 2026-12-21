import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const rootDir = process.cwd();
const [scriptName, targetWorkspace] = process.argv.slice(2);

if (!scriptName) {
  console.error("Uso: node scripts/run-workspaces.mjs <script> [workspaceDir]");
  process.exit(1);
}

function resolveRunner() {
  const userAgent = process.env.npm_config_user_agent ?? "";
  const execPath = process.env.npm_execpath ?? "";
  const isBun = userAgent.startsWith("bun/") || /(?:^|[/\\])bun(?:\.exe)?$/i.test(execPath);
  if (isBun) {
    return {
      bin: execPath && /(?:^|[/\\])bun(?:\.exe)?$/i.test(execPath) ? execPath : "bun",
      label: "bun",
    };
  }
  return { bin: process.platform === "win32" ? "npm.cmd" : "npm", label: "npm" };
}

function discoverWorkspaces() {
  const rootPkg = JSON.parse(readFileSync(resolve(rootDir, "package.json"), "utf8"));
  const patterns = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : [];
  const dirs = [];

  for (const pattern of patterns) {
    if (pattern.endsWith("/*")) {
      const parent = resolve(rootDir, pattern.slice(0, -2));
      if (!existsSync(parent)) continue;
      for (const entry of readdirSync(parent, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const wsDir = join(parent, entry.name);
        if (existsSync(join(wsDir, "package.json"))) dirs.push(wsDir);
      }
    } else {
      const wsDir = resolve(rootDir, pattern);
      if (existsSync(join(wsDir, "package.json"))) dirs.push(wsDir);
    }
  }
  return dirs.toSorted();
}

function runInWorkspace(wsDir, runner) {
  const pkgPath = join(wsDir, "package.json");
  if (!existsSync(pkgPath)) {
    console.error(`[workspaces] package.json não encontrado em ${wsDir}`);
    process.exit(1);
  }
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  if (!pkg.scripts?.[scriptName]) {
    return 0;
  }

  const res = spawnSync(runner.bin, ["run", scriptName], {
    cwd: wsDir,
    stdio: "inherit",
    env: process.env,
  });

  if (res.error) {
    console.error(
      `[workspaces] Erro ao executar ${runner.label} run ${scriptName} em ${wsDir}:`,
      res.error.message,
    );
    return 1;
  }
  return res.status ?? (res.signal ? 1 : 0);
}

const runner = resolveRunner();

if (targetWorkspace) {
  const wsDir = resolve(rootDir, targetWorkspace);
  process.exit(runInWorkspace(wsDir, runner));
}

const workspaces = discoverWorkspaces();
for (const wsDir of workspaces) {
  const code = runInWorkspace(wsDir, runner);
  if (code !== 0) process.exit(code);
}
