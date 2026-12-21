---
name: benchmark-visual-video
description: Capture before and after performance videos with live FPS, frame-time, RAM, WebGL, and PointLight telemetry HUD, compose a synchronized side-by-side comparison MP4 with objective SSIM and PSNR visual fidelity metrics, and generate an interactive HTML benchmark report with layman-friendly explanations and PNG-exportable charts. Use whenever running visual or 3D performance benchmarks, comparing optimizations before and after, checking for visual regressions, or generating a shareable performance report with videos and charts.
---

# Benchmark Visual e em Video (Antes vs Depois)

Este fluxo padroniza a medicao de performance 3D/Web com evidencia visual real: grava videos antes e depois com HUD de telemetria ao vivo, compara a fidelidade visual pixel a pixel (SSIM, PSNR e mapa de diferenca) e gera um relatorio HTML interativo com graficos exportaveis em PNG e explicacoes claras para qualquer pessoa entender.

## Pre-requisitos

- Servidor de desenvolvimento Vite acessivel localmente (ex.: porta `5174`)
- Chrome/Chromium com CDP habilitado (ex.: porta `9222`)
- `ffmpeg` instalado no `PATH` (`/opt/homebrew/bin` no macOS)
- `python3` com `Pillow` (`PIL`) disponivel para renderizar a tarja de metricas no video lado a lado (ha fallback automatico sem tarja caso `PIL` nao exista)
- Scripts do projeto presentes em `scripts/`:
  - `scripts/benchmark-video-capture.mjs`
  - `scripts/benchmark-video-compare.mjs`
  - `scripts/benchmark-html-report.mjs`

## Passo a Passo Obrigatorio

### 1. Capturar o estado ANTES (baseline real)

Antes de aplicar as otimizacoes (ou a partir do commit baseline), suba o servidor Vite e execute a captura `before`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node scripts/benchmark-video-capture.mjs \
  --port 5174 \
  --cdp-port 9222 \
  --label <slug>-before \
  --out-dir benchmarks/videos
```

O script aguarda o carregamento completo da cena 3D (`shaderWarmup` + modelos GLB), captura uma screenshot limpa (`<slug>-before.png`), injeta o HUD ao vivo (fase, FPS, ms, RAM, Shaders, PointLights e sparkline de 60 quadros), grava o video em tempo real nas 3 fases ativas (camera pan/zoom, interacoes de HUD e rodada completa com spawn de zumbis) e salva `<slug>-before.mp4` e `<slug>-before.json`.

### 2. Aplicar e validar as otimizacoes

Implemente as otimizacoes preservando a qualidade grafica configurada e valide com:

```bash
npm run format && npm run build && npm run check
```

Execute tambem os testes unitarios relevantes (`node --test ...`) antes de medir o estado `after`.

### 3. Capturar o estado DEPOIS (pos-otimizacao)

Com o servidor Vite servindo o codigo otimizado, rode a captura `after` com os mesmos parametros:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node scripts/benchmark-video-capture.mjs \
  --port 5174 \
  --cdp-port 9222 \
  --label <slug>-after \
  --out-dir benchmarks/videos
```

Inspecione visualmente `<slug>-before.png` e `<slug>-after.png` para confirmar que todos os modelos 3D e efeitos carregaram no mesmo estado antes de comparar.

### 4. Gerar video lado a lado e metricas visuais (SSIM/PSNR)

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node scripts/benchmark-video-compare.mjs \
  --before benchmarks/videos/<slug>-before.mp4 \
  --after benchmarks/videos/<slug>-after.mp4 \
  --before-json benchmarks/videos/<slug>-before.json \
  --after-json benchmarks/videos/<slug>-after.json \
  --out benchmarks/videos/<slug>-side-by-side.mp4 \
  --diff-img benchmarks/videos/<slug>-diff.png \
  --metrics-out benchmarks/videos/<slug>-visual-metrics.json
```

Isso produz:

- `benchmarks/videos/<slug>-side-by-side.mp4`: video sincronizado lado a lado com tarja superior comparando FPS, p95/max e PointLights
- `benchmarks/videos/<slug>-diff.png`: mapa de diferenca pixel a pixel amplificado (3.5x)
- `benchmarks/videos/<slug>-visual-metrics.json`: SSIM (%) e PSNR (dB) objetivos

### 5. Descrever as mudancas em linguagem acessivel

Crie `benchmarks/videos/<slug>-changes.json` contendo um array de objetos explicando cada otimizacao de forma compreensivel para pessoas leigas:

```json
[
  {
    "level": "Nivel 1 (Zero perda visual)",
    "title": "Titulo curto da mudanca",
    "summary": "Explicacao simples do que foi alterado.",
    "benefit": "Impacto pratico percebido no jogo (fluidez, memoria ou estabilidade).",
    "files": ["caminho/do/arquivo.tsx"]
  }
]
```

### 6. Gerar o relatorio HTML interativo com graficos exportaveis

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node scripts/benchmark-html-report.mjs \
  --title "<Titulo do Benchmark>" \
  --before-json benchmarks/videos/<slug>-before.json \
  --after-json benchmarks/videos/<slug>-after.json \
  --visual-json benchmarks/videos/<slug>-visual-metrics.json \
  --changes-json benchmarks/videos/<slug>-changes.json \
  --out benchmarks/reports/<slug>-report.html
```

O relatorio gerado e autocontido (offline) e inclui:

- Resumo executivo em linguagem simples e cards de ganho (delta)
- 4 graficos HiDPI (FPS medio, p95/max frame-time, quadros com engasgo e GPU/RAM), cada um com botao "Exportar PNG" alem do botao "Exportar Todos os Graficos (PNG)"
- Player embutido do video lado a lado
- Comparador visual interativo com cortina arrastavel (Antes vs Depois) e mapa de diferenca 3.5x expansivel
- Tabela clara das otimizacoes realizadas e beneficios

## Regras de Qualidade

- Nunca compare screenshots tiradas em estados de carregamento diferentes (verifique `geometries` e inspecione visualmente antes de concluir)
- Sempre encerre o servidor Vite temporario apos finalizar as capturas
- Sempre reporte os numeros exatos de FPS, p95, max, jank >50ms, PointLights, WebGL e SSIM/PSNR ao usuario com links diretos para o relatorio HTML e os videos gerados
