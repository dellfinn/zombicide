/* oxlint-disable max-lines-per-function -- Script autônomo de captura de vídeo e telemetria de benchmark via CDP + FFmpeg */
/**
 * Grava vídeo real de execução do jogo com HUD de telemetria ao vivo (FPS, frame-time, RAM, WebGL, PointLights),
 * captura screenshot limpa para comparação visual (SSIM/PSNR/slider) e salva JSON de métricas.
 *
 * Uso:
 *   node scripts/benchmark-video-capture.mjs --port 5174 --cdp-port 9222 --label fps60-before --out-dir benchmarks/videos
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const host = getArg("--host", "127.0.0.1");
const appPort = getArg("--port", "5173");
const cdpPort = getArg("--cdp-port", "9222");
const label = getArg("--label", "capture");
const outDir = resolve(process.cwd(), getArg("--out-dir", "benchmarks/videos"));

const protocol = "http://";
const targetUrl = `${protocol}${host}:${appPort}/`;
const cdpBase = `${protocol}${host}:${cdpPort}`;

async function openDedicatedTab() {
  const createdRes = await fetch(`${cdpBase}/json/new?${encodeURIComponent(targetUrl)}`, {
    method: "PUT",
  }).catch(() => null);
  if (createdRes && createdRes.ok) {
    const tab = await createdRes.json();
    return { wsUrl: tab.webSocketDebuggerUrl, tabId: tab.id, created: true };
  }
  const res = await fetch(`${cdpBase}/json/list`);
  if (!res.ok) throw new Error(`Falha ao consultar CDP na porta ${cdpPort} (HTTP ${res.status})`);
  const pages = await res.json();
  const existing = pages.find((p) => p.type === "page");
  if (!existing) throw new Error(`Nenhuma aba disponível no CDP porta ${cdpPort}`);
  return { wsUrl: existing.webSocketDebuggerUrl, tabId: existing.id, created: false };
}

class CdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener("open", () => {
        res();
      });
      this.ws.addEventListener("error", () => {
        rej(new Error("Falha WebSocket CDP"));
      });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method);
        if (handlers) {
          for (const h of handlers) h(msg.params);
        }
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) ?? [];
    list.push(fn);
    this.listeners.set(method, list);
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

function encodeScreencastToMp4(frames, outMp4Path) {
  if (frames.length === 0) {
    throw new Error("Nenhum frame capturado pelo Page.startScreencast");
  }
  const tmpDir = mkdtempSync(join(tmpdir(), "vigilia-screencast-"));
  try {
    const concatLines = [];
    for (let i = 0; i < frames.length; i++) {
      const frameFile = join(tmpDir, `frame_${String(i).padStart(5, "0")}.png`);
      writeFileSync(frameFile, Buffer.from(frames[i].data, "base64"));
      const nextTs = i + 1 < frames.length ? frames[i + 1].timestamp : frames[i].timestamp + 0.033;
      const dur = Math.max(0.016, Math.min(0.5, nextTs - frames[i].timestamp));
      concatLines.push(`file '${frameFile}'`, `duration ${dur.toFixed(4)}`);
    }
    const lastFile = join(tmpDir, `frame_${String(frames.length - 1).padStart(5, "0")}.png`);
    concatLines.push(`file '${lastFile}'`);
    const listFile = join(tmpDir, "frames.txt");
    writeFileSync(listFile, `${concatLines.join("\n")}\n`, "utf8");

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        listFile,
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "60",
        "-movflags",
        "+faststart",
        outMp4Path,
      ],
      { stdio: "pipe" },
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runCapture() {
  mkdirSync(outDir, { recursive: true });
  const { wsUrl, tabId, created } = await openDedicatedTab();
  const cdp = new CdpSession(wsUrl);
  const frames = [];

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: targetUrl });
    await new Promise((r) => {
      setTimeout(r, 1500);
    });

    // Navega até a mesa 3D e aguarda estabilização inicial + shader warmup
    const mountMetrics = await cdp.evaluate(`async () => {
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

      const screenRenders = {};
      const resources = {};
      await sleep(300);
      screenRenders.home_initial = counts();
      resources.home_initial = perf()?.sampleResources() ?? null;

      perf()?.reset();
      clickByText(/Campanha Solo/i);
      await sleep(600);
      screenRenders.solo_setup = counts();

      perf()?.reset();
      clickByText(/Iniciar|Começar|Entrar na Missão|Iniciar Partida/i);
      await sleep(2200);
      // Aguarda shaderWarmup e carregamento dos modelos GLB de cenário antes da captura limpa
      const waitDeadline = performance.now() + 5000;
      while (performance.now() < waitDeadline) {
        const res = perf()?.sampleResources();
        const warmup = perf()?.getShaderWarmup?.();
        if (warmup?.proceduralCompiled && (res?.webgl?.geometries ?? 0) >= 400) {
          break;
        }
        await sleep(200);
      }
      await sleep(400);
      screenRenders.table3d_mount = counts();
      resources.table3d_mount = perf()?.sampleResources() ?? null;
      return { screenRenders, resources };
    }`);

    // Captura screenshot limpa (sem HUD de telemetria) para comparação visual pixel a pixel
    const cleanShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    const outPng = join(outDir, `${label}.png`);
    writeFileSync(outPng, Buffer.from(cleanShot.data, "base64"));

    // Injeta HUD de telemetria ao vivo para ficar gravado no vídeo
    await cdp.evaluate(`() => {
      const existing = document.getElementById('vigilia-bench-hud');
      if (existing) existing.remove();
      const hud = document.createElement('div');
      hud.id = 'vigilia-bench-hud';
      Object.assign(hud.style, {
        position: 'fixed',
        top: '12px',
        left: '12px',
        zIndex: '999999',
        background: 'rgba(10, 10, 14, 0.86)',
        color: '#f5f5f4',
        border: '1px solid rgba(217, 119, 6, 0.65)',
        borderRadius: '10px',
        padding: '10px 14px',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        lineHeight: '1.45',
        minWidth: '270px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
        pointerEvents: 'none',
      });
      hud.innerHTML = '<div id="vbh-phase" style="font-weight:700;color:#fbbf24;margin-bottom:4px;">BENCHMARK: INICIANDO</div>' +
        '<div id="vbh-fps" style="font-size:18px;font-weight:800;color:#34d399;">-- FPS <span style="font-size:12px;font-weight:400;color:#d6d3d1;">(-- ms)</span></div>' +
        '<div id="vbh-stats" style="color:#d6d3d1;margin-top:4px;">RAM: -- MB · Shaders: -- · Luzes: --</div>' +
        '<canvas id="vbh-spark" width="250" height="34" style="margin-top:6px;display:block;border-radius:4px;background:rgba(255,255,255,0.05);"></canvas>';
      document.body.appendChild(hud);

      const history = [];
      let last = performance.now();
      const spark = document.getElementById('vbh-spark');
      const ctx = spark?.getContext('2d');
      window.__vigiliaBenchPhase = 'FASE 1 · CÂMERA (PAN/ZOOM)';

      const tick = (now) => {
        const dt = Math.max(0.1, now - last);
        last = now;
        history.push(dt);
        if (history.length > 60) history.shift();
        const avg = history.reduce((a, b) => a + b, 0) / history.length;
        const fps = Math.min(120, 1000 / avg);
        const res = window.__vigiliaPerf?.sampleResources?.();
        const lights = window.__vigiliaPerf?.getPointLightCount?.() ?? '--';

        const phaseEl = document.getElementById('vbh-phase');
        const fpsEl = document.getElementById('vbh-fps');
        const statsEl = document.getElementById('vbh-stats');
        if (phaseEl) phaseEl.textContent = window.__vigiliaBenchPhase || '';
        if (fpsEl) {
          const color = fps >= 55 ? '#34d399' : fps >= 45 ? '#fbbf24' : '#f87171';
          fpsEl.style.color = color;
          fpsEl.innerHTML = fps.toFixed(1) + ' FPS <span style="font-size:12px;font-weight:400;color:#d6d3d1;">(' + dt.toFixed(1) + ' ms)</span>';
        }
        if (statsEl && res) {
          const ram = res.jsHeap?.usedMB ?? '--';
          const progs = res.webgl?.programs ?? '--';
          statsEl.textContent = 'RAM: ' + ram + ' MB · Shaders: ' + progs + ' · Luzes: ' + lights;
        }
        if (ctx && spark) {
          ctx.clearRect(0, 0, spark.width, spark.height);
          // Linha 16.7ms (60 FPS)
          const y60 = spark.height - (16.7 / 60) * spark.height;
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
          ctx.beginPath();
          ctx.moveTo(0, y60);
          ctx.lineTo(spark.width, y60);
          ctx.stroke();
          // Barras de frame-time
          const bw = spark.width / 60;
          for (let i = 0; i < history.length; i++) {
            const v = Math.min(60, history[i]);
            const h = (v / 60) * spark.height;
            ctx.fillStyle = history[i] <= 18 ? '#34d399' : history[i] <= 35 ? '#fbbf24' : '#f87171';
            ctx.fillRect(i * bw, spark.height - h, Math.max(1, bw - 1), h);
          }
        }
        if (document.getElementById('vigilia-bench-hud')) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    }`);

    // Inicia gravação via Page.startScreencast
    cdp.on("Page.screencastFrame", (params) => {
      frames.push({
        data: params.data,
        timestamp: params.metadata?.timestamp ?? Date.now() / 1000,
      });
      void cdp.send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", {
      format: "png",
      maxWidth: 1280,
      maxHeight: 720,
      everyNthFrame: 1,
    });

    // Executa as 3 fases do benchmark enquanto grava
    const runMetrics = await cdp.evaluate(`async () => {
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

      // FASE 1: Câmera ativa (pan + zoom)
      window.__vigiliaBenchPhase = 'FASE 1 · CÂMERA ATIVA (PAN/ZOOM 2s)';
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

      // FASE 2: HUD-only (10 interações)
      window.__vigiliaBenchPhase = 'FASE 2 · INTERAÇÕES DE HUD (10x)';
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

      // FASE 3: Rodada completa (3 turnos + fase zumbi)
      window.__vigiliaBenchPhase = 'FASE 3 · RODADA COMPLETA + SPAWN ZUMBI';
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
      await sleep(250);
      return { screenRenders, frameBenchmarks, resources, diagnostics };
    }`);

    await cdp.send("Page.stopScreencast");

    const outMp4 = join(outDir, `${label}.mp4`);
    encodeScreencastToMp4(frames, outMp4);

    const report = {
      capturedAt: new Date().toISOString(),
      label,
      videoFile: outMp4,
      screenshotFile: outPng,
      capturedScreencastFrames: frames.length,
      screenRenders: { ...mountMetrics.screenRenders, ...runMetrics.screenRenders },
      frameBenchmarks: runMetrics.frameBenchmarks,
      resources: { ...mountMetrics.resources, ...runMetrics.resources },
      diagnostics: runMetrics.diagnostics,
    };

    const outJson = join(outDir, `${label}.json`);
    writeFileSync(outJson, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    console.log(
      `[video-capture] OK (${frames.length} frames) -> ${outMp4} | ${outPng} | ${outJson}`,
    );
  } finally {
    cdp.close();
    if (created && tabId) {
      await fetch(`${cdpBase}/json/close/${tabId}`).catch(() => {});
    }
  }
}

try {
  await runCapture();
} catch (err) {
  console.error("[video-capture] Erro:", err instanceof Error ? err.message : err);
  process.exit(1);
}
