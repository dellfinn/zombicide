# TASK_PERF120_05_HORDE_ANIM_AND_BENCHMARK — Telemetria Real WebGL2, Scheduler Central de Animações da Horda e Benchmark Playwright 120 FPS

## Contexto

Estamos executando a iniciativa **120 FPS Estáveis na Web sem Perda de Qualidade Gráfica ou Atmosfera** no repositório `/Volumes/SSD/Projects/zombicide`.

**Descobertas reais do baseline na Missão 4 (Quest 4 · Famine, 1440×813, dpr=1, Apple M4 / ANGLE Metal):**
1. **Cegueira na telemetria atual:** `window.__vigiliaPerf.sampleResources().webgl.drawCalls` reportava `1` (e `1` triângulo) porque o `EffectComposer` reseta `renderer.info.render` antes do último triângulo fullscreen. Interceptando o contexto WebGL2 real, o jogo emitia **2.549 draw calls/frame** (pico 2.589), **~914.782 triângulos**, **~819 trocas de shader**, **36 trocas de FBO** e **8,44 ms** de CPU só submetendo draws.
2. **Animação de horda distribuída:** em `GltfEnemyModel.tsx`, cada zumbi registra seu próprio `useFrame` individual rodando `controller.update(delta)` e chamando `invalidate()` todo frame, escalando mal quando há dezenas de zumbis na mesa.

### Regras Obrigatórias do Projeto
- Leia `AGENTS.md` e `apps/web/README.md` antes de alterar código.
- **Git Worktree dedicado:** crie um worktree separado em `../zombicide-wt-perf120-05` na branch `feat/perf120-05-horde-anim-benchmark` a partir de `main`. **Nunca** faça `git checkout` na árvore principal nem toque nos arquivos não relacionados em `tools/`.
- **Qualidade visual inegociável:** animações de movimento, ataque, dano e morte de todos os inimigos visíveis continuam 100% fluidas; otimização de taxa de atualização (`IDLE` distante / fora do frustum) deve ser imperceptível ao jogador.
- **Ferramentas:** use `@Git` para operações Git, `@codebase-memory-mcp` para rastrear símbolos, `@Playwright` em aba própria (`browser_tabs`) para validação em `http://localhost:5173`.
- **Qualidade de código:** rode `npx oxlint --fix`, `npx oxfmt`, `npx oxlint --deny-warnings --format=agent` (proibido silenciar lint/TS), `npm run build -w @vigilia/web` e `node --test`.
- **Shell no macOS:** prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Commit final:** commite todas as alterações na sua branch usando Conventional Commits, sem merge automático na `main` e sem force push.

---

## Contrato Compartilhado (5 Agentes Paralelos)

| Agente | Branch | Escopo Exclusivo |
| --- | --- | --- |
| **Agente 1** | `feat/perf120-01-outskirts-instancing` | `OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx`, `outskirtsInstancing.ts` (novo) |
| **Agente 2** | `feat/perf120-02-scenery-instancing` | `Scenery.tsx`, `sceneryInstancing.ts` (novo) |
| **Agente 3** | `feat/perf120-03-shadows-post-atmosphere` | `BoardLighting.tsx`, `SceneEnvironmentAndPost.tsx`, `Atmosphere.tsx`, `atmosphereShaders.ts`, `shadowUpdateController.ts` (novo) |
| **Agente 4** | `feat/perf120-04-canvas-lights-loop` | `GameBoardCanvas.tsx`, `ActiveHeroLight.tsx`, `DoorGlowDecals.tsx` (novo) |
| **Agente 5 (esta task)** | `feat/perf120-05-horde-anim-and-benchmark` | `runtimeMetrics.ts`, `renderProfiler.ts`, `runtimeMetrics.test.ts`, `GltfEnemyModel.tsx`, `enemyAnimationScheduler.ts` (novo), `enemyAnimationScheduler.test.ts` (novo), `tests/perf-120fps-benchmark.spec.ts` (novo) |

- **Proibido editar barrels compartilhados** (`enemies/index.ts`, `effects/index.ts`).
- **Props públicas preservadas:** `GltfEnemyModelProps` permanece inalterado; `VigiliaPerfApi` apenas **adiciona** `measureWebGlFrameProfile` (retrocompatível).

---

## Ownership Exclusivo de Arquivos

### Permitido editar / criar
- `apps/web/src/perf/runtimeMetrics.ts`
- `apps/web/src/perf/renderProfiler.ts`
- `apps/web/src/gameTable/tests/runtimeMetrics.test.ts`
- `apps/web/src/visual/enemies/GltfEnemyModel.tsx`
- `apps/web/src/visual/enemies/enemyAnimationScheduler.ts` (criar)
- `apps/web/src/visual/enemies/tests/enemyAnimationScheduler.test.ts` (criar)
- `tests/perf-120fps-benchmark.spec.ts` (criar)

### PROIBIDO tocar
- `apps/web/src/gameTable/GameBoardCanvas.tsx` (Agente 4)
- `apps/web/src/visual/effects/*`, `apps/web/src/visual/board/*` (Agentes 1, 2, 3 e 4)
- `apps/web/src/visual/enemies/EnemyHordeGroup.tsx`, `EnemyMiniature.tsx` (apenas leitura)
- `tools/*` (alterações locais não relacionadas)

---

## Requisitos Detalhados

### 1. Telemetria real de Draw Calls e CPU Span (`runtimeMetrics.ts` + `renderProfiler.ts`)
- Adicione em `runtimeMetrics.ts` a função `measureWebGlFrameProfile(durationMs?: number): Promise<WebGlFrameProfileReport>` e exponha em `window.__vigiliaPerf.measureWebGlFrameProfile`:
  - Obtém o contexto `WebGL2RenderingContext` do `activeWebGlRenderer` (ou `domElement.getContext("webgl2")` se disponível).
  - Durante `durationMs` (padrão `1500` ms), envolve temporariamente `drawElements`, `drawArrays`, `drawElementsInstanced`, `drawArraysInstanced`, `useProgram` e `bindFramebuffer`, coletando por frame:
    - `drawCalls` (avg / max)
    - `instancedDrawCalls` (avg / max)
    - `triangles` (avg / max)
    - `programSwitches` (avg / max)
    - `fboSwitches` (avg / max)
    - `cpuDrawSpanMs` (avg / p95 / max — intervalo entre o 1º e último draw call do frame)
    - `activeRenderedFrames`
  - **Restaura sempre** os métodos originais em bloco `try/finally` (mesmo em caso de erro) e funciona com fallback seguro em ambiente Node (sem `window`/WebGL).
  - Expanda `FrameTimingReport` em `measureFrameTimings` para incluir `jankFramesOver8ms` (orçamento de 120 FPS = 8,33 ms) mantendo `jankFramesOver16ms` e `jankFramesOver50ms`.

### 2. Scheduler central de animações da horda (`enemyAnimationScheduler.ts` + `GltfEnemyModel.tsx`)
- Crie `enemyAnimationScheduler.ts`:
  - Mantém um registro leve de entradas `{ id, rootObject, controller, accumDelta, phaseSlot }`.
  - Função pura de decisão `resolveEnemyAnimationStepInterval(state, inFrustum)`:
    - Estados ativos (`WALK`, `ATTACK`, `HIT`, `DEATH`, `SPAWN`): `0` (atualiza **todo frame**, 120 Hz).
    - `IDLE` dentro do frustum da câmera: `1 / 30` s (30 Hz suave para respiração/balanço em idle, acumulando `delta` corretamente para manter a velocidade real da animação — zero perda visual, 75% menos CPU de skinning em 120 FPS!).
    - `IDLE` fora do frustum: pula atualização (`Infinity`) até voltar ao frustum.
    - `DEAD`: não atualiza.
  - Em `GltfEnemyModel.tsx`:
    - Registre/desregistre o `controller` no scheduler compartilhado (usando `useFrame` coordenado por timestamp de frame único, garantindo que o loop do scheduler rode **exatamente 1 vez por frame** independentemente de quantos `GltfEnemyModel` estejam montados — sem precisar tocar em `EnemyHordeGroup.tsx`!).
    - Remova a chamada redundante `if (controller.getState() !== "DEAD") invalidate()` que travava o pipeline de invalidação.
    - Use `THREE.Frustum` + `THREE.Matrix4` pré-alocados fora do `useFrame` (zero alocação em loop — regra `@react-three/no-new-in-loop`).

### 3. Suite automatizada de benchmark 120 FPS (`tests/perf-120fps-benchmark.spec.ts`)
- Crie um teste Playwright dedicado que:
  1. Abre `http://localhost:5173`, inicia a **Missão 4 (Quest 4 · Famine)** e aguarda a mesa 3D ficar pronta.
  2. Executa `window.__vigiliaPerf.measureWebGlFrameProfile(2000)` + `sampleResources()` + `getPointLightCount()` + `measureFrames(2000)` durante movimento suave de câmera (`wheel` / pan).
  3. Imprime uma tabela clara comparando com o baseline gravado como constante (`BASELINE_M4`: `drawCalls: 2549`, `cpuDrawSpanMs: 8.44`, `pointLights: 11`, `triangles: 914782`).
  4. Faz assertions de sanidade (que o profiler retorna dados válidos, `drawCalls > 0`, `cpuDrawSpanMs >= 0`, `jankFramesOver50ms === 0`). Inclua um modo opcional via env `PERF_ASSERT_120_TARGETS=1` para rodar pós-merge das 5 branches validando as metas finais (`drawCalls < 600`, `pointLights <= 5`, `cpuDrawSpanMs < 5.0`).

---

## Verificação e Medição de Performance

1. **Testes unitários:**
   - Atualize `apps/web/src/gameTable/tests/runtimeMetrics.test.ts` cobrindo `jankFramesOver8ms` e `measureWebGlFrameProfile` (fallback Node + mock WebGL2).
   - Crie `apps/web/src/visual/enemies/tests/enemyAnimationScheduler.test.ts` cobrindo frustum culling, throttle de `IDLE` com acumulação exata de `delta`, atualização imediata de `ATTACK`/`WALK` e execução única por frame com múltiplos inimigos.
2. **Lint, formatação e build:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --fix apps/web/src/perf/runtimeMetrics.ts apps/web/src/perf/renderProfiler.ts apps/web/src/gameTable/tests/runtimeMetrics.test.ts apps/web/src/visual/enemies/GltfEnemyModel.tsx apps/web/src/visual/enemies/enemyAnimationScheduler.ts apps/web/src/visual/enemies/tests/enemyAnimationScheduler.test.ts tests/perf-120fps-benchmark.spec.ts
   npx oxfmt apps/web/src/perf/runtimeMetrics.ts apps/web/src/perf/renderProfiler.ts apps/web/src/gameTable/tests/runtimeMetrics.test.ts apps/web/src/visual/enemies/GltfEnemyModel.tsx apps/web/src/visual/enemies/enemyAnimationScheduler.ts apps/web/src/visual/enemies/tests/enemyAnimationScheduler.test.ts tests/perf-120fps-benchmark.spec.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/perf/runtimeMetrics.ts apps/web/src/perf/renderProfiler.ts apps/web/src/gameTable/tests/runtimeMetrics.test.ts apps/web/src/visual/enemies/GltfEnemyModel.tsx apps/web/src/visual/enemies/enemyAnimationScheduler.ts apps/web/src/visual/enemies/tests/enemyAnimationScheduler.test.ts tests/perf-120fps-benchmark.spec.ts
   node --test apps/web/src/gameTable/tests/runtimeMetrics.test.ts apps/web/src/visual/enemies/tests/enemyAnimationScheduler.test.ts
   npm run build -w @vigilia/web
   ```
3. **Validação Playwright:** rode `npx playwright test tests/perf-120fps-benchmark.spec.ts` (com `npm run dev` ativo) e inclua os números medidos no resumo final.
