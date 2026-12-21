import { execFileSync } from "node:child_process";

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function listPidsOnPort(port) {
  try {
    const out = execFileSync("lsof", ["-ti", `:${port}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .split(/\s+/)
      .map((s) => Number(s.trim()))
      .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
  } catch {
    return [];
  }
}

async function waitUntilPortFree(port, deadline) {
  if (Date.now() >= deadline || listPidsOnPort(port).length === 0) return;
  await sleep(100);
  await waitUntilPortFree(port, deadline);
}

async function freeSinglePort(port) {
  const pids = listPidsOnPort(port);
  if (pids.length === 0) return;

  console.log(
    `[ports] Porta ${port} ocupada (PID ${pids.join(", ")}). Encerrando processo anterior...`,
  );
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // processo já encerrou
    }
  }

  await waitUntilPortFree(port, Date.now() + 1500);

  const remaining = listPidsOnPort(port);
  if (remaining.length > 0) {
    for (const pid of remaining) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        // processo já encerrou
      }
    }
    await sleep(150);
  }
}

export async function freePorts(ports) {
  const uniquePorts = [...new Set(ports.map(Number).filter((p) => Number.isInteger(p) && p > 0))];
  await Promise.all(uniquePorts.map((port) => freeSinglePort(port)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cliPorts = process.argv.slice(2);
  if (cliPorts.length > 0) {
    await freePorts(cliPorts);
  }
}
