# Prompts — Migração Completa para WebGPURenderer (5 Frentes Paralelas)

### Task 01 - Core WebGPURenderer Factory, R3F v9 Async Integration & Canvases

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Execute integralmente a especificação em `TASK_WEBGPU_01_RENDERER_CORE_AND_CANVAS.md` na raiz do repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Crie e trabalhe em um git worktree dedicado com a branch `feat/webgpu-01-renderer-core` (nunca faça `git checkout` na árvore principal).
2. Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `TASK_WEBGPU_01_RENDERER_CORE_AND_CANVAS.md` antes de editar qualquer arquivo.
3. Respeite estritamente o escopo exclusivo de arquivos da Task 01 (não toque em arquivos das Tasks 02, 03, 04 ou 05).
4. Prefixe comandos shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`, valide com `node --test`, `npx oxlint --deny-warnings --format=agent` e `npm run build`, sem disable comments ou `@ts-ignore`.
5. Ao concluir, faça commit via `@Git` seguindo Conventional Commits na branch `feat/webgpu-01-renderer-core`, sem merge automático na `main` e sem force push.
````

### Task 02 - Native THREE.PostProcessing TSL Pipeline & WebGPU-Safe IBL Environment

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Execute integralmente a especificação em `TASK_WEBGPU_02_POSTPROCESSING_AND_ENV_TSL.md` na raiz do repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Crie e trabalhe em um git worktree dedicado com a branch `feat/webgpu-02-postprocessing-tsl` (nunca faça `git checkout` na árvore principal).
2. Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `TASK_WEBGPU_02_POSTPROCESSING_AND_ENV_TSL.md` antes de editar qualquer arquivo.
3. Respeite estritamente o escopo exclusivo de arquivos da Task 02 (não toque em arquivos das Tasks 01, 03, 04 ou 05).
4. Prefixe comandos shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`, valide com `node --test`, `npx oxlint --deny-warnings --format=agent` e `npm run build`, sem disable comments ou `@ts-ignore`.
5. Ao concluir, faça commit via `@Git` seguindo Conventional Commits na branch `feat/webgpu-02-postprocessing-tsl`, sem merge automático na `main` e sem force push.
````

### Task 03 - Atmosphere, Outskirts Materials, Puddles & Outskirts Particles in TSL

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Execute integralmente a especificação em `TASK_WEBGPU_03_ATMOSPHERE_OUTSKIRTS_TSL.md` na raiz do repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Crie e trabalhe em um git worktree dedicado com a branch `feat/webgpu-03-atmosphere-tsl` (nunca faça `git checkout` na árvore principal).
2. Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `TASK_WEBGPU_03_ATMOSPHERE_OUTSKIRTS_TSL.md` antes de editar qualquer arquivo.
3. Respeite estritamente o escopo exclusivo de arquivos da Task 03 (não toque em arquivos das Tasks 01, 02, 04 ou 05).
4. Prefixe comandos shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`, valide com `node --test`, `npx oxlint --deny-warnings --format=agent` e `npm run build`, sem disable comments ou `@ts-ignore`.
5. Ao concluir, faça commit via `@Git` seguindo Conventional Commits na branch `feat/webgpu-03-atmosphere-tsl`, sem merge automático na `main` e sem force push.
````

### Task 04 - Board Gameplay VFX, Seals, Decals & Combat Particles in TSL

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Execute integralmente a especificação em `TASK_WEBGPU_04_BOARD_EFFECTS_SHADERS_TSL.md` na raiz do repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Crie e trabalhe em um git worktree dedicado com a branch `feat/webgpu-04-board-vfx-tsl` (nunca faça `git checkout` na árvore principal).
2. Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `TASK_WEBGPU_04_BOARD_EFFECTS_SHADERS_TSL.md` antes de editar qualquer arquivo.
3. Respeite estritamente o escopo exclusivo de arquivos da Task 04 (não toque em arquivos das Tasks 01, 02, 03 ou 05).
4. Prefixe comandos shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`, valide com `node --test`, `npx oxlint --deny-warnings --format=agent` e `npm run build`, sem disable comments ou `@ts-ignore`.
5. Ao concluir, faça commit via `@Git` seguindo Conventional Commits na branch `feat/webgpu-04-board-vfx-tsl`, sem merge automático na `main` e sem force push.
````

### Task 05 - WebGPU Shader Warmup, Dual-Backend Telemetry & 120 FPS Benchmark Suite

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Execute integralmente a especificação em `TASK_WEBGPU_05_PERF_WARMUP_AND_BENCHMARK.md` na raiz do repositório `/Volumes/SSD/Projects/zombicide`.

Regras obrigatórias:
1. Crie e trabalhe em um git worktree dedicado com a branch `feat/webgpu-05-perf-and-benchmark` (nunca faça `git checkout` na árvore principal).
2. Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `TASK_WEBGPU_05_PERF_WARMUP_AND_BENCHMARK.md` antes de editar qualquer arquivo.
3. Respeite estritamente o escopo exclusivo de arquivos da Task 05 (não toque em arquivos das Tasks 01, 02, 03 ou 04).
4. Prefixe comandos shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`, valide com `node --test`, `npx oxlint --deny-warnings --format=agent` e `npm run build`, sem disable comments ou `@ts-ignore`.
5. Ao concluir, faça commit via `@Git` seguindo Conventional Commits na branch `feat/webgpu-05-perf-and-benchmark`, sem merge automático na `main` e sem force push.
````
