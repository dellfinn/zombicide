/* oxlint-disable max-lines-per-function -- Script autônomo de benchmark de browser (re-renders, FPS/frame-time, RAM JS Heap e WebGL) */
/**
 * Coleta métricas reais de runtime no navegador (Re-renders, FPS/Frame-time, RAM JS Heap e WebGL)
 * conectando ao Chrome headless via CDP local.
 *
 * Uso:
 *   node scripts/benchmark-browser-runtime.mjs --port 5173 --cdp-port 9222 --out benchmarks/tier-c-after.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const host = getArg("--host", "127.0.0.1");
const appPort = getArg("--port", "5173");
const cdpPort = getArg("--cdp-port", "9222");
const outFile = getArg("--out", "");

const protocol = "http://";
const targetUrl = `${protocol}${host}:${appPort}/`;
const cdpBase = `${protocol}${host}:${cdpPort}`;

async function getCdpWebSocketUrl() {
  const res = await fetch(`${cdpBase}/json/list`);
  if (!res.ok) {
    throw new Error(`Falha ao consultar CDP na porta ${cdpPort} (HTTP ${res.status})`);
  }
  const pages = await res.json();
  const createdRes = await fetch(`${cdpBase}/json/new?${encodeURIComponent(targetUrl)}`, {
    method: "PUT",
  }).catch(() => null);
  if (createdRes && createdRes.ok) {
    const tab = await createdRes.json();
    return { wsUrl: tab.webSocketDebuggerUrl, tabId: tab.id, created: true };
  }
  const existing = pages.find((p) => p.type === "page" && p.url.startsWith(targetUrl));
  if (!existing) {
    throw new Error(`Nenhuma aba encontrada no CDP porta ${cdpPort} para a porta ${appPort}`);
  }
  return { wsUrl: existing.webSocketDebuggerUrl, tabId: existing.id, created: false };
}

class SimpleCdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
    this.ready = new Promise((resolveReady, rejectReady) => {
      this.ws.addEventListener("open", () => {
        resolveReady();
      });
      this.ws.addEventListener("error", () => {
        rejectReady(new Error("Falha ao conectar via WebSocket CDP"));
      });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = ++this.seq;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(${expression})()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text ?? "Erro ao avaliar expressão no browser");
    }
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

async function runBenchmark() {
  const { wsUrl, tabId, created } = await getCdpWebSocketUrl();
  const cdp = new SimpleCdpClient(wsUrl);
  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url: targetUrl });
    await new Promise((r) => {
      setTimeout(r, 1500);
    });

    const data = await cdp.evaluate(`async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const perf = () => window.__vigiliaPerf;
      const counts = () => {
        const snap = perf()?.snapshot();
        if (!snap) return {};
        return Object.fromEntries(Object.entries(snap.totals).map(([k, v]) => [k, v.renders]));
      };
      const clickByText = (rx) => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => rx.test((b.textContent || '').trim()));
        if (btn) btn.click();
        return Boolean(btn);
      };
      const clickByAria = (rx) => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => rx.test(b.getAttribute('aria-label') || ''));
        if (btn) btn.click();
        return Boolean(btn);
      };

      const screenRenders = {};
      const resources = {};
      const frameBenchmarks = {};

      await sleep(300);
      screenRenders.home_initial = counts();
      resources.home_initial = perf()?.sampleResources() ?? null;

      perf()?.reset();
      clickByText(/Campanha Solo/i);
      await sleep(600);
      screenRenders.solo_setup = counts();

      perf()?.reset();
      clickByText(/Iniciar|Começar|Entrar na Missão|Iniciar Partida/i);
      await sleep(2500);
      screenRenders.table3d_mount = counts();
      resources.table3d_mount = perf()?.sampleResources() ?? null;

      // FPS / Frame-time sob câmera ativa (pan/zoom contínuo no canvas por 2s)
      const canvas = document.querySelector('canvas');
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const framePromise = perf()?.measureFrames(2000);
        canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, buttons: 1, bubbles: true }));
        for (let step = 0; step < 30; step++) {
          const angle = (step / 30) * Math.PI * 2;
          canvas.dispatchEvent(new PointerEvent('pointermove', {
            clientX: cx + Math.cos(angle) * 90,
            clientY: cy + Math.sin(angle) * 60,
            buttons: 1,
            bubbles: true,
          }));
          canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: step % 2 === 0 ? -40 : 40, bubbles: true }));
          await sleep(60);
        }
        canvas.dispatchEvent(new PointerEvent('pointerup', { clientX: cx, clientY: cy, buttons: 0, bubbles: true }));
        frameBenchmarks.camera_active_pan_zoom_2s = await framePromise;
      }

      // HUD-only 10 interactions + frame timings durante interação HUD
      perf()?.reset();
      const hudFramePromise = perf()?.measureFrames(1400);
      for (let i = 0; i < 4; i++) {
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          /^(Ficha|Fechar|×)$/i.test((b.textContent || '').trim()) || /ficha/i.test(b.getAttribute('aria-label') || '')
        );
        if (btn) btn.click();
        await sleep(90);
      }
      for (let i = 0; i < 4; i++) {
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          /Registro|Recolher/i.test((b.textContent || '').trim()) || /registro|log/i.test(b.getAttribute('aria-label') || '')
        );
        if (btn) btn.click();
        await sleep(90);
      }
      for (let i = 0; i < 2; i++) {
        clickByAria(/áudio/i);
        await sleep(90);
      }
      frameBenchmarks.hud_only_interactions_1_4s = await hudFramePromise;
      screenRenders.table3d_hud_only_10_interactions = counts();
      resources.after_hud_interactions = perf()?.sampleResources() ?? null;
      const pointLightsAfterHud = perf()?.getPointLightCount?.() ?? null;

      // Gameplay 3 turns (rodada completa + fase zumbi)
      perf()?.reset();
      const roundFramePromise = perf()?.measureFrames(1800);
      for (let i = 0; i < 3; i++) {
        clickByText(/Encerrar|Passar|Fim do Turno/i);
        await sleep(450);
      }
      frameBenchmarks.gameplay_round_3_turns_1_8s = await roundFramePromise;
      screenRenders.table3d_gameplay_round_3_turns = counts();
      resources.after_gameplay_round = perf()?.sampleResources() ?? null;
      const diagnostics = {
        shaderWarmup: perf()?.getShaderWarmup?.() ?? null,
        pointLightsAfterHud,
        pointLightsAfterRound: perf()?.getPointLightCount?.() ?? null,
      };

      return { screenRenders, frameBenchmarks, resources, diagnostics };
    }`);

    const report = {
      capturedAt: new Date().toISOString(),
      phase: "after_tier_c_refactor",
      gameTable3DLoc: 161,
      engineBenchmarkFile: "benchmarks/tier-c-engine-after.json",
      ...data,
    };

    if (outFile) {
      const absOut = resolve(process.cwd(), outFile);
      mkdirSync(dirname(absOut), { recursive: true });
      writeFileSync(absOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
      console.log(`[browser-benchmark] Salvo em ${absOut}`);
    } else {
      console.log(JSON.stringify(report, null, 2));
    }
  } finally {
    cdp.close();
    if (created && tabId) {
      await fetch(`${cdpBase}/json/close/${tabId}`).catch(() => {});
    }
  }
}

try {
  await runBenchmark();
} catch (err) {
  console.error("[browser-benchmark] Erro:", err instanceof Error ? err.message : err);
  process.exit(1);
}
