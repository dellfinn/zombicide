# TASK_PERF120_03_SHADOWS_POST_ATMOSPHERE — Sombras Sob Demanda, Pós-Processamento Enxuto e Névoa Sem Overdraw

## Contexto

Estamos executando a iniciativa **120 FPS Estáveis na Web sem Perda de Qualidade Gráfica ou Atmosfera** no repositório `/Volumes/SSD/Projects/zombicide`.

**Baseline real medido na Missão 4 (Quest 4 · Famine, 1440×813, dpr=1, Apple M4 / ANGLE Metal):**
- Draw calls reais por frame: **2.549** (multiplicados pelos passes de shadow map + N8AO + cena)
- Trocas de framebuffer (FBO): **36 / frame**
- Tempo de CPU apenas submetendo draw calls (`cpuDrawSpanMs`): **8,44 ms** (orçamento 120 FPS = **8,33 ms**)
- Gargalos nesta frente:
  1. `BoardLighting.tsx` usa `<SoftShadows size={18} samples={6} focus={0.45} />` (PCSS caro em todos os fragmentos PBR) e o shadow map (`1536×1536`) é re-renderizado todo frame mesmo com 90% da cena estática.
  2. `Atmosphere.tsx` + `atmosphereShaders.ts` empilham **3 planos gigantes** transparentes sobrepostos (6 leituras de `sampler3D` por pixel de tela) e usam `setInterval(..., 1000 / 24)` concorrendo com o `rAF`.
  3. `SceneEnvironmentAndPost.tsx` roda `N8AO` + `Bloom` + `ToneMapping` + `Vignette` + `Noise` sem ajuste fino de amostras nem controle adaptativo de `dpr`.

### Regras Obrigatórias do Projeto
- Leia `AGENTS.md` e `apps/web/README.md` antes de alterar código.
- **Git Worktree dedicado:** crie um worktree separado em `../zombicide-wt-perf120-03` na branch `feat/perf120-03-shadows-post-atmosphere` a partir de `main`. **Nunca** faça `git checkout` na árvore principal nem toque nos arquivos não relacionados em `tools/`.
- **Qualidade visual inegociável:** manter **Bloom**, **ToneMapping AgX**, **Vignette**, **Film Grain**, **N8AO**, **sombras suaves** e a **névoa atmosférica medieval** com a mesma identidade visual sombria e cinematográfica.
- **Ferramentas:** use `@Git` para operações Git, `@codebase-memory-mcp` para rastrear símbolos, `@Playwright` em aba própria (`browser_tabs`) para validação visual em `http://localhost:5173`.
- **Qualidade de código:** rode `npx oxlint --fix`, `npx oxfmt`, `npx oxlint --deny-warnings --format=agent` (proibido silenciar lint/TS), `npm run build -w @vigilia/web` e `node --test`.
- **Shell no macOS:** prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Commit final:** commite todas as alterações na sua branch usando Conventional Commits, sem merge automático na `main` e sem force push.

---

## Contrato Compartilhado (5 Agentes Paralelos)

| Agente | Branch | Escopo Exclusivo |
| --- | --- | --- |
| **Agente 1** | `feat/perf120-01-outskirts-instancing` | `OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx`, `outskirtsInstancing.ts` (novo) |
| **Agente 2** | `feat/perf120-02-scenery-instancing` | `Scenery.tsx`, `sceneryInstancing.ts` (novo) |
| **Agente 3 (esta task)** | `feat/perf120-03-shadows-post-atmosphere` | `BoardLighting.tsx`, `SceneEnvironmentAndPost.tsx`, `Atmosphere.tsx`, `atmosphereShaders.ts`, `shadowUpdateController.ts` (novo), testes novos |
| **Agente 4** | `feat/perf120-04-canvas-lights-loop` | `GameBoardCanvas.tsx`, `ActiveHeroLight.tsx`, `DoorGlowDecals.tsx` (novo) |
| **Agente 5** | `feat/perf120-05-horde-anim-and-benchmark` | `runtimeMetrics.ts`, `renderProfiler.ts`, `GltfEnemyModel.tsx`, `enemyAnimationScheduler.ts` (novo), `tests/perf-120fps-benchmark.spec.ts` (novo) |

- **Proibido editar barrels compartilhados** (`board/index.ts`, `effects/index.ts`).
- **Props públicas preservadas:** `BoardLightingProps`, `SceneEnvironmentAndPostProps` e `Atmosphere` props permanecem 100% retrocompatíveis.

---

## Ownership Exclusivo de Arquivos

### Permitido editar / criar
- `apps/web/src/visual/board/BoardLighting.tsx`
- `apps/web/src/visual/board/shadowUpdateController.ts` (criar)
- `apps/web/src/visual/board/tests/shadowUpdateController.test.ts` (criar)
- `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`
- `apps/web/src/visual/effects/Atmosphere.tsx`
- `apps/web/src/visual/effects/atmosphereShaders.ts`
- `apps/web/src/visual/effects/tests/atmosphere-perf.test.ts` (criar)

### PROIBIDO tocar
- `apps/web/src/gameTable/GameBoardCanvas.tsx` (Agente 4)
- `apps/web/src/visual/effects/OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx` (Agente 1)
- `apps/web/src/visual/effects/Scenery.tsx` (Agente 2)
- `apps/web/src/visual/effects/ActiveHeroLight.tsx` (Agente 4)
- `apps/web/src/perf/*`, `apps/web/src/visual/enemies/*` (Agente 5)
- `tools/*` (alterações locais não relacionadas)

---

## Requisitos Detalhados

### 1. Sombras suaves eficientes e atualização inteligente (`BoardLighting.tsx` + `shadowUpdateController.ts`)
- Em `BoardLighting.tsx`:
  - Remova `<SoftShadows size={18} samples={6} focus={0.45} />` (que injeta PCSS custoso em cada fragmento PBR da cena) e configure `gl.shadowMap.type = THREE.PCFSoftShadowMap` com `shadow-radius={3.2}`, `shadow-bias={-0.00025}`, `shadow-normalBias={0.018}` e `shadow-mapSize={[shadowMapSize, shadowMapSize]}`.
  - Crie `shadowUpdateController.ts` com uma política pura e testável de atualização de shadow map:
    - Define `gl.shadowMap.autoUpdate = false` quando ativo em `BoardLighting`.
    - Dispara `gl.shadowMap.needsUpdate = true` imediatamente na montagem, nos primeiros frames de carregamento de GLBs (ex: primeiros 2 s em cadência de 10 Hz para capturar modelos assíncronos que terminam de carregar) e depois em cadência adaptativa leve (ex: ~15–20 Hz durante animações contínuas ou imediato via função exportada `requestShadowMapRefresh()`), evitando re-renderizar o shadow map de todo o cenário 120×/s!
    - Ao desmontar `BoardLighting`, restaura `gl.shadowMap.autoUpdate = true` para não afetar outras cenas (como Debug Studio 3D).

### 2. Pós-processamento enxuto e `dpr` adaptativo (`SceneEnvironmentAndPost.tsx`)
- Mantenha todos os efeitos artísticos no preset `high`: `N8AO`, `Bloom`, `ToneMapping (AgX)`, `Vignette` e `Noise`.
- Calibre `N8AO` mantendo o mesmo `aoRadius={0.65}` e `intensity={1.6}`, mas reduzindo custo por pixel (`halfRes`, `aoSamples={8}`, `denoiseSamples={4}`, `quality="performance"`).
- Mantenha `<EffectComposer multisampling={0} enableNormalPass={false}>` (o `N8AO` já gerencia sua própria passagem de profundidade/normal; desabilitar normal pass redundante quando possível sem quebrar `N8AO` — validar visualmente!).
- Adicione um guard leve de **resolução dinâmica opcional** (controlado via `useFrame` com média móvel exponencial do `delta`, sem alocar objetos): se o preset for `"high"` e o `devicePixelRatio` for `> 1.25`, começa no teto configurado (ex: `Math.min(window.devicePixelRatio, 1.5)`), e só reduz suavemente para `1.25` ou `1.0` se o frame time sustentado passar de `9.5 ms` por > 1 s (restaurando quando voltar a `< 6.5 ms`).

### 3. Reduzir overdraw da névoa e eliminar `setInterval` de 24 Hz (`Atmosphere.tsx` + `atmosphereShaders.ts`)
- Em `Atmosphere.tsx`:
  - Remova o `window.setInterval(() => { if (!document.hidden) invalidate(); }, 1000 / 24)` — atualize os uniforms `time` dos shaders diretamente em um único `useFrame` (respeitando `reducedMotion`).
  - Reduza `FOG_LAYER_SPECS` de **3 planos gigantes sobrepostos** para **1 plano unificado** em `y = 0.55` usando um `VEIL_FRAGMENT_SHADER` atualizado que combina 2 camadas de drift/parallax (baixa + alta) em um único passe de fragmento (2 leituras de `sampler3D` no total em vez de 6 — corte de **66% de overdraw e texture fetches** mantendo a mesma densidade, cor e movimento orgânico da névoa em torno do tabuleiro!).

---

## Verificação e Medição de Performance

1. **Testes unitários:**
   - `apps/web/src/visual/board/tests/shadowUpdateController.test.ts`: testa a política de refresh inicial, throttle em steady-state, `requestShadowMapRefresh()` imediato e restauração de `autoUpdate`.
   - `apps/web/src/visual/effects/tests/atmosphere-perf.test.ts`: verifica que o shader de névoa consolidado compila com os uniforms esperados e que há apenas 1 camada de plano de névoa.
2. **Lint, formatação e build:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --fix apps/web/src/visual/board/BoardLighting.tsx apps/web/src/visual/board/shadowUpdateController.ts apps/web/src/visual/board/tests/shadowUpdateController.test.ts apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx apps/web/src/visual/effects/Atmosphere.tsx apps/web/src/visual/effects/atmosphereShaders.ts apps/web/src/visual/effects/tests/atmosphere-perf.test.ts
   npx oxfmt apps/web/src/visual/board/BoardLighting.tsx apps/web/src/visual/board/shadowUpdateController.ts apps/web/src/visual/board/tests/shadowUpdateController.test.ts apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx apps/web/src/visual/effects/Atmosphere.tsx apps/web/src/visual/effects/atmosphereShaders.ts apps/web/src/visual/effects/tests/atmosphere-perf.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/board/BoardLighting.tsx apps/web/src/visual/board/shadowUpdateController.ts apps/web/src/visual/board/tests/shadowUpdateController.test.ts apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx apps/web/src/visual/effects/Atmosphere.tsx apps/web/src/visual/effects/atmosphereShaders.ts apps/web/src/visual/effects/tests/atmosphere-perf.test.ts
   node --test apps/web/src/visual/board/tests/shadowUpdateController.test.ts apps/web/src/visual/effects/tests/atmosphere-perf.test.ts
   npm run build -w @vigilia/web
   ```
3. **Validação visual via `@Playwright` (aba própria via `browser_tabs`):**
   - Abra a Missão 4 em `http://localhost:5173`, confira visualmente sombras suaves no tabuleiro, AO de contato, Bloom nas tochas/janelas, Vignette e névoa ao redor do tabuleiro. Registre a redução de draw calls (shadow pass eliminado na maioria dos frames) e FBO switches.
