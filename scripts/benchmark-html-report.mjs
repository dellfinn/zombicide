/* oxlint-disable max-lines-per-function -- Gerador autônomo de relatório HTML interativo com gráficos exportáveis em PNG e comparador visual */
/**
 * Gera um relatório HTML autossuficiente e didático (para leigos e devs) comparando ANTES vs DEPOIS:
 * - Resumo executivo em linguagem simples + cartões de KPI
 * - Veredito de qualidade visual com SSIM/PSNR, slider interativo Antes/Depois e vídeo lado a lado
 * - 4 gráficos Canvas HiDPI (FPS, Frame-Time p50/p95/max, Jank frames, GPU/RAM) com botão "Exportar PNG"
 *
 * Uso:
 *   node scripts/benchmark-html-report.mjs \
 *     --title "Otimização para 60 FPS (Nível 1 + Nível 2)" \
 *     --before-json benchmarks/videos/fps60-before.json \
 *     --after-json benchmarks/videos/fps60-after.json \
 *     --visual-json benchmarks/videos/fps60-visual-metrics.json \
 *     --changes-json benchmarks/videos/fps60-changes.json \
 *     --out benchmarks/reports/fps60-optimization-report.html
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const args = process.argv.slice(2);
const getArg = (flag, fallback = "") => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const title = getArg("--title", "Relatório de Benchmark — Antes vs. Depois");
const beforeJsonPath = resolve(process.cwd(), getArg("--before-json"));
const afterJsonPath = resolve(process.cwd(), getArg("--after-json"));
const visualJsonPath = getArg("--visual-json")
  ? resolve(process.cwd(), getArg("--visual-json"))
  : "";
const changesJsonPath = getArg("--changes-json")
  ? resolve(process.cwd(), getArg("--changes-json"))
  : "";
const outHtmlPath = resolve(process.cwd(), getArg("--out", "benchmarks/reports/report.html"));

function readJson(path) {
  if (!path || !existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8"));
}

function toDataUri(filePath) {
  if (!filePath || !existsSync(filePath)) return "";
  const b64 = readFileSync(filePath).toString("base64");
  return `data:image/png;base64,${b64}`;
}

function relFromReport(targetPath) {
  if (!targetPath) return "";
  return relative(dirname(outHtmlPath), targetPath).split("\\").join("/");
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function pctDelta(before, after) {
  if (!Number.isFinite(before) || !Number.isFinite(after) || before === 0) return null;
  return Math.round(((after - before) / Math.abs(before)) * 1000) / 10;
}

function formatDeltaBadge(before, after, higherIsBetter = true) {
  const pct = pctDelta(before, after);
  if (pct === null) return `<span class="badge neutral">—</span>`;
  const improved = higherIsBetter ? pct > 0 : pct < 0;
  const cls = Math.abs(pct) < 1 ? "neutral" : improved ? "good" : "warn";
  const sign = pct > 0 ? "+" : "";
  return `<span class="badge ${cls}">${sign}${pct}%</span>`;
}

function buildHtml(payload) {
  const { before, after, visual, changes, reportTitle, imgs, videos } = payload;

  const camB = before.frameBenchmarks?.camera_active_pan_zoom_2s;
  const camA = after.frameBenchmarks?.camera_active_pan_zoom_2s;
  const hudB = before.frameBenchmarks?.hud_only_interactions_1_4s;
  const hudA = after.frameBenchmarks?.hud_only_interactions_1_4s;
  const rndB = before.frameBenchmarks?.gameplay_round_3_turns_1_8s;
  const rndA = after.frameBenchmarks?.gameplay_round_3_turns_1_8s;

  const avgFpsB =
    Math.round((((camB?.fps ?? 0) + (hudB?.fps ?? 0) + (rndB?.fps ?? 0)) / 3) * 100) / 100;
  const avgFpsA =
    Math.round((((camA?.fps ?? 0) + (hudA?.fps ?? 0) + (rndA?.fps ?? 0)) / 3) * 100) / 100;

  const lightsB = before.diagnostics?.pointLightsAfterRound ?? 0;
  const lightsA = after.diagnostics?.pointLightsAfterRound ?? 0;
  const ssimPct = visual?.visualMetrics?.ssimPercent ?? null;
  const psnrDb = visual?.visualMetrics?.psnrDb ?? null;

  const ssimVerdict =
    ssimPct === null
      ? "Compare lado a lado no slider abaixo"
      : ssimPct >= 98
        ? "Visual praticamente idêntico (perda imperceptível)"
        : ssimPct >= 94
          ? "Altíssima fidelidade visual (diferenças sutis de brilho)"
          : "Diferença visual moderada — inspecione no slider";

  const chartData = {
    fps: {
      labels: ["Câmera (Pan/Zoom)", "Interações HUD", "Rodada + Zumbis"],
      before: [camB?.fps ?? 0, hudB?.fps ?? 0, rndB?.fps ?? 0],
      after: [camA?.fps ?? 0, hudA?.fps ?? 0, rndA?.fps ?? 0],
      target: 60,
    },
    frameTime: {
      labels: ["Câmera p95", "HUD p95", "Rodada p95", "Rodada Máx (pico)"],
      before: [
        camB?.frameTimeMs?.p95 ?? 0,
        hudB?.frameTimeMs?.p95 ?? 0,
        rndB?.frameTimeMs?.p95 ?? 0,
        rndB?.frameTimeMs?.max ?? 0,
      ],
      after: [
        camA?.frameTimeMs?.p95 ?? 0,
        hudA?.frameTimeMs?.p95 ?? 0,
        rndA?.frameTimeMs?.p95 ?? 0,
        rndA?.frameTimeMs?.max ?? 0,
      ],
      target: 16.7,
    },
    janks: {
      labels: ["Câmera >16.7ms", "HUD >16.7ms", "Rodada >16.7ms", "Total >50ms"],
      before: [
        camB?.jankFramesOver16ms ?? 0,
        hudB?.jankFramesOver16ms ?? 0,
        rndB?.jankFramesOver16ms ?? 0,
        (camB?.jankFramesOver50ms ?? 0) +
          (hudB?.jankFramesOver50ms ?? 0) +
          (rndB?.jankFramesOver50ms ?? 0),
      ],
      after: [
        camA?.jankFramesOver16ms ?? 0,
        hudA?.jankFramesOver16ms ?? 0,
        rndA?.jankFramesOver16ms ?? 0,
        (camA?.jankFramesOver50ms ?? 0) +
          (hudA?.jankFramesOver50ms ?? 0) +
          (rndA?.jankFramesOver50ms ?? 0),
      ],
    },
    gpuRam: {
      labels: ["PointLights Ativas", "Shaders WebGL", "RAM Pós-Rodada (MB)"],
      before: [
        lightsB,
        before.resources?.after_gameplay_round?.webgl?.programs ?? 0,
        before.resources?.after_gameplay_round?.jsHeap?.usedMB ?? 0,
      ],
      after: [
        lightsA,
        after.resources?.after_gameplay_round?.webgl?.programs ?? 0,
        after.resources?.after_gameplay_round?.jsHeap?.usedMB ?? 0,
      ],
    },
  };

  const changeRows = (changes ?? [])
    .map(
      (c) => `
      <tr>
        <td><span class="pill ${c.tier === "Nível 1" ? "tier1" : "tier2"}">${escapeHtml(c.tier)}</span></td>
        <td><strong>${escapeHtml(c.title)}</strong><div class="muted">${escapeHtml(c.file ?? "")}</div></td>
        <td>${escapeHtml(c.plainExplanation)}</td>
        <td>${escapeHtml(c.visualImpact)}</td>
      </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(reportTitle)}</title>
<style>
  :root {
    --bg: #0c0a09; --surface: #171412; --surface-2: #1f1b18; --border: #2e2824;
    --text: #f5f5f4; --muted: #a8a29e; --amber: #f59e0b; --green: #34d399; --red: #f87171; --blue: #60a5fa;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.55; }
  .wrap { max-width: 1220px; margin: 0 auto; padding: 28px 20px 64px; }
  header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 20px; margin-bottom: 24px; }
  h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -0.02em; }
  h2 { margin: 32px 0 12px; font-size: 20px; color: #fef3c7; }
  .subtitle { color: var(--muted); font-size: 14px; }
  .btn { background: #d97706; color: #0c0a09; border: 0; border-radius: 8px; padding: 9px 14px; font-weight: 700; font-size: 13px; cursor: pointer; transition: opacity .15s; }
  .btn:hover { opacity: 0.9; }
  .btn-ghost { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }
  .explainer { background: linear-gradient(135deg, rgba(217,119,6,0.12), rgba(52,211,153,0.08)); border: 1px solid rgba(245,158,11,0.35); border-radius: 14px; padding: 18px 22px; margin-bottom: 24px; }
  .explainer h3 { margin: 0 0 8px; color: #fbbf24; font-size: 16px; }
  .explainer p { margin: 0; color: #e7e5e4; font-size: 14.5px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin-bottom: 24px; }
  .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
  .kpi-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
  .kpi-val { font-size: 26px; font-weight: 800; margin: 6px 0 4px; display: flex; align-items: center; gap: 10px; }
  .kpi-sub { font-size: 12.5px; color: var(--muted); }
  .badge { font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
  .badge.good { background: rgba(52,211,153,0.18); color: var(--green); }
  .badge.warn { background: rgba(248,113,113,0.18); color: var(--red); }
  .badge.neutral { background: rgba(168,162,158,0.18); color: var(--muted); }
  .charts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(520px, 1fr)); gap: 18px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px; }
  .card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
  .card-title { font-weight: 700; font-size: 15.5px; margin: 0 0 2px; }
  .card-desc { font-size: 12.5px; color: var(--muted); margin: 0; }
  canvas.chart { width: 100%; height: 270px; display: block; border-radius: 8px; background: #12100e; }
  .video-box video { width: 100%; border-radius: 10px; border: 1px solid var(--border); background: #000; }
  .slider-wrap { position: relative; width: 100%; aspect-ratio: 16/9; overflow: hidden; border-radius: 10px; border: 1px solid var(--border); user-select: none; background: #000; }
  .slider-wrap img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
  .slider-after { clip-path: inset(0 0 0 50%); }
  .slider-line { position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; background: #fbbf24; pointer-events: none; box-shadow: 0 0 10px rgba(251,191,36,0.9); }
  .slider-tag { position: absolute; top: 12px; padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; background: rgba(12,10,9,0.82); border: 1px solid var(--border); }
  .slider-tag.left { left: 12px; color: #fbbf24; }
  .slider-tag.right { right: 12px; color: #34d399; }
  input[type="range"].curtain { width: 100%; margin-top: 10px; accent-color: #f59e0b; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th, td { text-align: left; padding: 11px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
  .muted { color: var(--muted); font-size: 12px; margin-top: 2px; }
  .pill { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
  .pill.tier1 { background: rgba(52,211,153,0.16); color: var(--green); }
  .pill.tier2 { background: rgba(96,165,250,0.16); color: var(--blue); }
  .two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 18px; }
  .diff-preview { width: 100%; border-radius: 8px; border: 1px solid var(--border); margin-top: 10px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${escapeHtml(reportTitle)}</h1>
      <div class="subtitle">Gerado em ${new Date().toLocaleString("pt-BR")} · Comparativo real via Chrome CDP + FFmpeg (1280×720)</div>
    </div>
    <button class="btn" id="export-all-btn">⬇ Exportar Todos os Gráficos (PNG)</button>
  </header>

  <section class="explainer">
    <h3>Em português simples: o que mudou na prática?</h3>
    <p>
      O jogo saiu de <strong>${avgFpsB} FPS</strong> de média sob carga ativa para <strong>${avgFpsA} FPS</strong>
      (meta: <strong>60 FPS</strong>, onde cada quadro precisa levar menos de <strong>16,7 ms</strong>).
      A quantidade de luzes dinâmicas calculadas em cada pixel caiu de <strong>${lightsB}</strong> para <strong>${lightsA}</strong>,
      mantendo toda a estética dark fantasy (sombras suaves, brilho/Bloom e oclusão de contato N8AO no preset Alto).
      ${ssimPct !== null ? `A fidelidade visual medida pixel a pixel foi de <strong>${ssimPct}% (SSIM)</strong> — ${ssimVerdict.toLowerCase()}.` : ""}
    </p>
  </section>

  <section class="kpis">
    <div class="kpi">
      <div class="kpi-label">FPS Médio (Carga Ativa)</div>
      <div class="kpi-val">${avgFpsA} FPS ${formatDeltaBadge(avgFpsB, avgFpsA, true)}</div>
      <div class="kpi-sub">Antes: ${avgFpsB} FPS · Alvo: 60 FPS</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Câmera (Pan + Zoom)</div>
      <div class="kpi-val">${camA?.fps ?? "-"} FPS ${formatDeltaBadge(camB?.fps, camA?.fps, true)}</div>
      <div class="kpi-sub">p95: ${camB?.frameTimeMs?.p95 ?? "-"} ms → ${camA?.frameTimeMs?.p95 ?? "-"} ms</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Pior Frame na Rodada</div>
      <div class="kpi-val">${rndA?.frameTimeMs?.max ?? "-"} ms ${formatDeltaBadge(rndB?.frameTimeMs?.max, rndA?.frameTimeMs?.max, false)}</div>
      <div class="kpi-sub">Antes: ${rndB?.frameTimeMs?.max ?? "-"} ms (quanto menor, mais liso)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Fidelidade Visual (SSIM)</div>
      <div class="kpi-val">${ssimPct !== null ? `${ssimPct}%` : "N/A"} ${ssimPct !== null ? `<span class="badge good">${psnrDb ?? "∞"} dB</span>` : ""}</div>
      <div class="kpi-sub">${escapeHtml(ssimVerdict)}</div>
    </div>
  </section>

  <h2>1. Gráficos de Desempenho (Exportáveis em PNG)</h2>
  <div class="charts-grid">
    <div class="card">
      <div class="card-head">
        <div>
          <p class="card-title">FPS Efetivo por Cenário (Maior é melhor)</p>
          <p class="card-desc">Quadros por segundo durante movimento real. Linha tracejada = meta de 60 FPS.</p>
        </div>
        <button class="btn btn-ghost" data-export="chart-fps" data-name="grafico-fps-antes-depois.png">Exportar PNG</button>
      </div>
      <canvas id="chart-fps" class="chart"></canvas>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <p class="card-title">Tempo de Quadro — p95 e Pior Pico (Menor é melhor)</p>
          <p class="card-desc">Quanto tempo o computador leva para desenhar cada quadro. Acima de 16,7 ms há queda de FPS.</p>
        </div>
        <button class="btn btn-ghost" data-export="chart-frametime" data-name="grafico-frametime-antes-depois.png">Exportar PNG</button>
      </div>
      <canvas id="chart-frametime" class="chart"></canvas>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <p class="card-title">Estabilidade — Quadros com Atraso / Engasgo (Menor é melhor)</p>
          <p class="card-desc">Quantidade de frames acima de 16,7 ms (perdeu 60 FPS) e acima de 50 ms (travadinha perceptível).</p>
        </div>
        <button class="btn btn-ghost" data-export="chart-janks" data-name="grafico-janks-estabilidade.png">Exportar PNG</button>
      </div>
      <canvas id="chart-janks" class="chart"></canvas>
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <p class="card-title">Carga de GPU e Memória (Luzes, Shaders e RAM)</p>
          <p class="card-desc">Menos luzes por pixel e shaders estáveis aliviam a placa de vídeo mantendo o visual.</p>
        </div>
        <button class="btn btn-ghost" data-export="chart-gpu" data-name="grafico-gpu-ram.png">Exportar PNG</button>
      </div>
      <canvas id="chart-gpu" class="chart"></canvas>
    </div>
  </div>

  <h2>2. Comparação Visual — Vídeo Lado a Lado e Slider Antes/Depois</h2>
  <div class="two-col">
    <div class="card video-box">
      <div class="card-head">
        <div>
          <p class="card-title">Vídeo Sincronizado Lado a Lado (Com FPS ao vivo)</p>
          <p class="card-desc">Esquerda: ANTES · Direita: DEPOIS — gravado em tempo real durante câmera, HUD e rodada zumbi.</p>
        </div>
      </div>
      ${
        videos.sideBySide
          ? `<video controls playsinline preload="metadata" src="${escapeHtml(videos.sideBySide)}"></video>
             <div class="muted" style="margin-top:8px;">Arquivos individuais: <a style="color:#fbbf24" href="${escapeHtml(videos.before)}">Antes (.mp4)</a> · <a style="color:#34d399" href="${escapeHtml(videos.after)}">Depois (.mp4)</a></div>`
          : `<p class="muted">Vídeo lado a lado não informado.</p>`
      }
    </div>

    <div class="card">
      <div class="card-head">
        <div>
          <p class="card-title">Slider Visual (Arraste para comparar qualidade gráfica)</p>
          <p class="card-desc">Screenshots limpas do mesmo quadro inicial da mesa 3D sem overlay.</p>
        </div>
      </div>
      ${
        imgs.before && imgs.after
          ? `<div class="slider-wrap" id="slider-wrap">
               <img src="${imgs.before}" alt="Antes" />
               <img src="${imgs.after}" alt="Depois" class="slider-after" id="slider-after" />
               <div class="slider-line" id="slider-line"></div>
               <div class="slider-tag left">ANTES</div>
               <div class="slider-tag right">DEPOIS</div>
             </div>
             <input type="range" min="0" max="100" value="50" class="curtain" id="curtain-range" aria-label="Comparar antes e depois" />`
          : `<p class="muted">Screenshots comparativas não disponíveis.</p>`
      }
      ${
        imgs.diff
          ? `<details style="margin-top:10px;"><summary style="cursor:pointer;color:#fbbf24;font-size:13px;">Ver mapa amplificado de diferença pixel a pixel (3.5×)</summary><img class="diff-preview" src="${imgs.diff}" alt="Diferença pixel a pixel" /></details>`
          : ""
      }
    </div>
  </div>

  ${
    changeRows
      ? `<h2>3. O que foi otimizado (Explicação clara)</h2>
         <div class="card">
           <table>
             <thead><tr><th>Nível</th><th>Otimização</th><th>Como melhora os 60 FPS (para leigos)</th><th>Impacto Visual</th></tr></thead>
             <tbody>${changeRows}</tbody>
           </table>
         </div>`
      : ""
  }
</div>

<script>
const CHART_DATA = ${JSON.stringify(chartData)};

function drawGroupedBarChart(canvasId, cfg) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const dpr = 2;
  const cssW = canvas.clientWidth || 540;
  const cssH = 270;
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = '#12100e';
  ctx.fillRect(0, 0, cssW, cssH);

  const pad = { top: 38, right: 20, bottom: 44, left: 52 };
  const plotW = cssW - pad.left - pad.right;
  const plotH = cssH - pad.top - pad.bottom;

  const allVals = [...cfg.before, ...cfg.after, ...(cfg.target ? [cfg.target] : [])];
  const rawMax = Math.max(10, ...allVals);
  const maxVal = Math.ceil(rawMax * 1.18);

  // Legend
  ctx.font = '600 12px -apple-system, sans-serif';
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(pad.left, 12, 12, 12);
  ctx.fillStyle = '#e7e5e4'; ctx.fillText('Antes', pad.left + 18, 22);
  ctx.fillStyle = '#34d399'; ctx.fillRect(pad.left + 74, 12, 12, 12);
  ctx.fillStyle = '#e7e5e4'; ctx.fillText('Depois', pad.left + 92, 22);
  if (cfg.targetLabel) {
    ctx.strokeStyle = '#60a5fa'; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(pad.left + 160, 18); ctx.lineTo(pad.left + 182, 18); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#93c5fd'; ctx.fillText(cfg.targetLabel, pad.left + 188, 22);
  }

  // Grid lines
  ctx.font = '11px ui-monospace, monospace';
  for (let i = 0; i <= 4; i++) {
    const val = (maxVal / 4) * i;
    const y = pad.top + plotH - (val / maxVal) * plotH;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(cssW - pad.right, y); ctx.stroke();
    ctx.fillStyle = '#a8a29e';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round(val) + (cfg.unit || ''), pad.left - 8, y + 4);
  }

  // Target line
  if (cfg.target) {
    const ty = pad.top + plotH - (cfg.target / maxVal) * plotH;
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(pad.left, ty); ctx.lineTo(cssW - pad.right, ty); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }

  // Bars
  const groupW = plotW / cfg.labels.length;
  const barW = Math.min(38, groupW * 0.28);
  const gap = 8;

  cfg.labels.forEach((label, i) => {
    const cx = pad.left + groupW * i + groupW / 2;
    const vals = [
      { v: cfg.before[i], x: cx - barW - gap / 2, color: '#f59e0b' },
      { v: cfg.after[i], x: cx + gap / 2, color: '#34d399' },
    ];
    vals.forEach(({ v, x, color }) => {
      const h = (v / maxVal) * plotH;
      const y = pad.top + plotH - h;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, Math.max(2, h), [5, 5, 0, 0]);
      ctx.fill();
      ctx.fillStyle = '#f5f5f4';
      ctx.textAlign = 'center';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillText(String(v), x + barW / 2, y - 6);
    });
    ctx.fillStyle = '#d6d3d1';
    ctx.textAlign = 'center';
    ctx.font = '600 11.5px -apple-system, sans-serif';
    ctx.fillText(label, cx, cssH - 16);
  });
}

function renderAllCharts() {
  drawGroupedBarChart('chart-fps', { ...CHART_DATA.fps, unit: '', targetLabel: 'Meta 60 FPS' });
  drawGroupedBarChart('chart-frametime', { ...CHART_DATA.frameTime, unit: 'ms', targetLabel: 'Orçamento 16.7ms' });
  drawGroupedBarChart('chart-janks', { ...CHART_DATA.janks, unit: '' });
  drawGroupedBarChart('chart-gpu', { ...CHART_DATA.gpuRam, unit: '' });
}

function exportCanvas(id, filename) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const a = document.createElement('a');
  a.download = filename;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

document.querySelectorAll('[data-export]').forEach((btn) => {
  btn.addEventListener('click', () => exportCanvas(btn.dataset.export, btn.dataset.name));
});

document.getElementById('export-all-btn')?.addEventListener('click', () => {
  document.querySelectorAll('[data-export]').forEach((btn, idx) => {
    setTimeout(() => exportCanvas(btn.dataset.export, btn.dataset.name), idx * 250);
  });
});

const range = document.getElementById('curtain-range');
const afterImg = document.getElementById('slider-after');
const line = document.getElementById('slider-line');
if (range && afterImg && line) {
  range.addEventListener('input', () => {
    const pct = Number(range.value);
    afterImg.style.clipPath = 'inset(0 0 0 ' + pct + '%)';
    line.style.left = pct + '%';
  });
}

renderAllCharts();
window.addEventListener('resize', renderAllCharts);
</script>
</body>
</html>`;
}

function run() {
  const before = readJson(beforeJsonPath);
  const after = readJson(afterJsonPath);
  if (!before || !after) {
    throw new Error("Arquivos --before-json e --after-json são obrigatórios e devem existir.");
  }
  const visual = readJson(visualJsonPath);
  const changes = readJson(changesJsonPath);

  const html = buildHtml({
    before,
    after,
    visual,
    changes,
    reportTitle: title,
    imgs: {
      before: toDataUri(before.screenshotFile),
      after: toDataUri(after.screenshotFile),
      diff: toDataUri(visual?.visualMetrics?.diffImageFile),
    },
    videos: {
      before: relFromReport(before.videoFile),
      after: relFromReport(after.videoFile),
      sideBySide: relFromReport(visual?.sideBySideVideo),
    },
  });

  mkdirSync(dirname(outHtmlPath), { recursive: true });
  writeFileSync(outHtmlPath, html, "utf8");
  console.log(`[html-report] OK -> ${outHtmlPath}`);
}

try {
  run();
} catch (err) {
  console.error("[html-report] Erro:", err instanceof Error ? err.message : err);
  process.exit(1);
}
