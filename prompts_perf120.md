### Task 01 - Outskirts Instancing, Janelas e Halos Quentes (Fase 1A + 3A)

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Leia o AGENTS.md e o apps/web/README.md, depois execute integralmente a task descrita em TASK_PERF120_01_OUTSKIRTS_INSTANCING.md no root do repositório. Crie e use um git worktree dedicado em ../zombicide-wt-perf120-01 na branch feat/perf120-01-outskirts-instancing, respeite estritamente o escopo exclusivo de arquivos do Agente 1 (sem tocar em arquivos compartilhados nem em tools/), preserve 100% da qualidade gráfica e atmosfera, rode oxlint --deny-warnings, oxfmt, node --test e npm run build -w @vigilia/web, valide visualmente no Playwright em aba própria via browser_tabs e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 02 - Scenery Instancing de Muralhas e Props (Fase 1B)

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Leia o AGENTS.md e o apps/web/README.md, depois execute integralmente a task descrita em TASK_PERF120_02_SCENERY_INSTANCING.md no root do repositório. Crie e use um git worktree dedicado em ../zombicide-wt-perf120-02 na branch feat/perf120-02-scenery-instancing, respeite estritamente o escopo exclusivo de arquivos do Agente 2 (sem tocar em arquivos compartilhados nem em tools/), preserve 100% da qualidade gráfica e posicionamento das muralhas/props, rode oxlint --deny-warnings, oxfmt, node --test e npm run build -w @vigilia/web, valide visualmente no Playwright em aba própria via browser_tabs e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 03 - Sombras Sob Demanda, Pós-Processamento e Névoa Sem Overdraw (Fase 2)

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Leia o AGENTS.md e o apps/web/README.md, depois execute integralmente a task descrita em TASK_PERF120_03_SHADOWS_POST_ATMOSPHERE.md no root do repositório. Crie e use um git worktree dedicado em ../zombicide-wt-perf120-03 na branch feat/perf120-03-shadows-post-atmosphere, respeite estritamente o escopo exclusivo de arquivos do Agente 3 (sem tocar em arquivos compartilhados nem em tools/), preserve 100% da qualidade gráfica (Bloom, AgX, Vignette, Grain, AO, sombras suaves e névoa), rode oxlint --deny-warnings, oxfmt, node --test e npm run build -w @vigilia/web, valide visualmente no Playwright em aba própria via browser_tabs e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 04 - Loop 120 Hz Unificado, Config WebGL e Decals nas Portas (Fase 3B)

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Leia o AGENTS.md e o apps/web/README.md, depois execute integralmente a task descrita em TASK_PERF120_04_CANVAS_LIGHTS_LOOP.md no root do repositório. Crie e use um git worktree dedicado em ../zombicide-wt-perf120-04 na branch feat/perf120-04-canvas-lights-loop, respeite estritamente o escopo exclusivo de arquivos do Agente 4 (sem tocar em arquivos compartilhados nem em tools/), preserve a lanterna dinâmica do herói e o clima quente nas portas via DoorGlowDecals, rode oxlint --deny-warnings, oxfmt, node --test e npm run build -w @vigilia/web, valide visualmente no Playwright em aba própria via browser_tabs e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````

### Task 05 - Telemetria WebGL2 Real, Scheduler da Horda e Benchmark 120 FPS (Fase 1C + 3C)

````markdown
@Git @desktop-commander @Playwright @codebase-memory-mcp

Leia o AGENTS.md e o apps/web/README.md, depois execute integralmente a task descrita em TASK_PERF120_05_HORDE_ANIM_AND_BENCHMARK.md no root do repositório. Crie e use um git worktree dedicado em ../zombicide-wt-perf120-05 na branch feat/perf120-05-horde-anim-benchmark, respeite estritamente o escopo exclusivo de arquivos do Agente 5 (sem tocar em arquivos compartilhados nem em tools/), implemente o profiler real WebGL2, o scheduler central de animações da horda com frustum culling e o benchmark Playwright tests/perf-120fps-benchmark.spec.ts, rode oxlint --deny-warnings, oxfmt, node --test e npm run build -w @vigilia/web, execute o benchmark com npm run dev ativo e deixe tudo commitado via @Git em Conventional Commits sem merge na main.
````
