# TASK_PERF120_04_CANVAS_LIGHTS_LOOP — Loop 120 Hz Unificado, Config WebGL Limpa e Decals Luminosos nas Portas

## Contexto

Estamos executando a iniciativa **120 FPS Estáveis na Web sem Perda de Qualidade Gráfica ou Atmosfera** no repositório `/Volumes/SSD/Projects/zombicide`.

**Baseline real medido na Missão 4 (Quest 4 · Famine, 1440×813, dpr=1, Apple M4 / ANGLE Metal):**
- `PointLights` ativas: **11** (4 delas vêm diretamente de `doorPlacements.slice(0, 4).map(<pointLight ...>)` em `GameBoardCanvas.tsx`).
- `GameBoardCanvas.tsx` usa `frameloop="demand"` (mas 100% dos frames são renderizados por invalidações concorrentes), `dpr={[1, 2]}` no preset `high`, e `glConfig.antialias = true` mesmo quando `EffectComposer` está ativo (desperdiçando banda de MSAA no backbuffer não usado).
- `ActiveHeroLight.tsx` aplica throttle artificial de `FLICKER_INVALIDATE_INTERVAL_SEC = 0.05` (20 Hz) que gera ritmo travado em monitores de 120 Hz.

### Regras Obrigatórias do Projeto
- Leia `AGENTS.md` e `apps/web/README.md` antes de alterar código.
- **Git Worktree dedicado:** crie um worktree separado em `../zombicide-wt-perf120-04` na branch `feat/perf120-04-canvas-lights-loop` a partir de `main`. **Nunca** faça `git checkout` na árvore principal nem toque nos arquivos não relacionados em `tools/`.
- **Qualidade visual inegociável:** manter o brilho quente alaranjado (`#ff9340`) nas portas abertas e fechadas (inclusive em **todas** as portas, não apenas nas 4 primeiras!) e manter a lanterna dinâmica real do herói ativo (`ActiveHeroLight`) com flicker fluido em 120 Hz.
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
| **Agente 3** | `feat/perf120-03-shadows-post-atmosphere` | `BoardLighting.tsx`, `SceneEnvironmentAndPost.tsx`, `Atmosphere.tsx`, `atmosphereShaders.ts`, `shadowUpdateController.ts` (novo) |
| **Agente 4 (esta task)** | `feat/perf120-04-canvas-lights-loop` | `GameBoardCanvas.tsx`, `ActiveHeroLight.tsx`, `DoorGlowDecals.tsx` (novo), `doorGlowDecals.test.ts` (novo) |
| **Agente 5** | `feat/perf120-05-horde-anim-and-benchmark` | `runtimeMetrics.ts`, `renderProfiler.ts`, `GltfEnemyModel.tsx`, `enemyAnimationScheduler.ts` (novo), `tests/perf-120fps-benchmark.spec.ts` (novo) |

- **Proibido editar barrels compartilhados** (`apps/web/src/visual/effects/index.ts`). Importe `DoorGlowDecals` diretamente de `../visual/effects/DoorGlowDecals` dentro de `GameBoardCanvas.tsx`.
- **Props públicas preservadas:** `GameBoardCanvasProps` e `ActiveHeroLightProps` permanecem 100% retrocompatíveis.

---

## Ownership Exclusivo de Arquivos

### Permitido editar / criar
- `apps/web/src/gameTable/GameBoardCanvas.tsx`
- `apps/web/src/visual/effects/ActiveHeroLight.tsx`
- `apps/web/src/visual/effects/DoorGlowDecals.tsx` (criar)
- `apps/web/src/visual/effects/tests/doorGlowDecals.test.ts` (criar)

### PROIBIDO tocar
- `apps/web/src/visual/effects/OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx` (Agente 1)
- `apps/web/src/visual/effects/Scenery.tsx` (Agente 2)
- `apps/web/src/visual/board/BoardLighting.tsx`, `SceneEnvironmentAndPost.tsx`, `Atmosphere.tsx`, `atmosphereShaders.ts` (Agente 3)
- `apps/web/src/perf/*`, `apps/web/src/visual/enemies/*` (Agente 5)
- `tools/*` (alterações locais não relacionadas)

---

## Requisitos Detalhados

### 1. Substituir os 4 `<pointLight>` das portas por `DoorGlowDecals.tsx` (1 único `InstancedMesh`)
- Em `GameBoardCanvas.tsx`, hoje existe:
  ```tsx
  {doorPlacements.slice(0, 4).map((door) => (
    <pointLight key={door.doorId} position={[door.placement.position[0], 1.05, door.placement.position[2]]} color="#ff9340" intensity={door.state === "open" ? 6.8 : 3.4} ... />
  ))}
  ```
- Crie `apps/web/src/visual/effects/DoorGlowDecals.tsx`:
  - Renderiza **1 único `THREE.InstancedMesh`** com um halo luminoso quente (`#ff9340`) projetado sobre o piso em torno de **todas** as portas em `doorPlacements` (não limitado a 4!).
  - Usa `InstancedBufferAttribute` (`aIntensity` maior quando `state === "open"` e menor quando `"closed"`, `aPhase` determinístico por `doorId`) + `ShaderMaterial` com `AdditiveBlending`, `depthWrite: false`, `toneMapped: false`, gradiente radial suave e flicker orgânico animado via `uTime` em `useFrame` (pausado quando `reducedMotion === true`).
  - Substitua o bloco `.slice(0, 4).map(<pointLight>)` em `GameBoardCanvas.tsx` por `<DoorGlowDecals doors={doorPlacements} tileSize={DEFAULT_TILE_SIZE} reducedMotion={reducedMotion} />`.
  - Resultado: **-4 `PointLights` reais** (menos loops PBR em todos os fragmentos) e iluminação de portas mais uniforme em todo o tabuleiro.

### 2. Otimizar configuração do `<Canvas>` e unificar o loop 120 Hz (`GameBoardCanvas.tsx`)
- **Visibilidade da aba:** adicione um hook leve `useDocumentHidden()` (`document.visibilityState === "hidden"` + listener `visibilitychange`).
- **`frameloop`:** troque `frameloop="demand"` por `frameloop={isHidden ? "never" : "always"}` para que, enquanto a aba está visível, o R3F sincronize diretamente com o VSync do monitor (60/120/144 Hz) sem micro-stutters de invalidação esparsa, e pare completamente o uso de GPU quando a aba estiver em segundo plano.
- **`glConfig`:** defina `antialias: false` quando `graphicsQuality !== "low"` (pois `SceneEnvironmentAndPost` usa `EffectComposer`, onde o antialias do backbuffer não tem efeito visual e desperdiça banda), mantendo `powerPreference: "high-performance"`, `toneMapping: THREE.AgXToneMapping`, `toneMappingExposure: 1.02`.
- **`dpr`:** ajuste para `low: [1, 1]`, `medium: [1, 1.25]`, `high: [1, 1.5]` (excelente nitidez em telas Retina cortando 44% do fill-rate em relação a `dpr=2`, sem borrão perceptível).

### 3. Flicker nativo em 120 Hz na lanterna do herói (`ActiveHeroLight.tsx`)
- Mantenha a `<pointLight>` real em `ActiveHeroLight.tsx` (ela é a luz dinâmica protagonista da atmosfera!).
- Remova a limitação artificial de `FLICKER_INVALIDATE_INTERVAL_SEC = 0.05` (20 Hz) e chamadas desnecessárias a `invalidate()` em cada frame quando o `frameloop` é contínuo, mantendo o damping suave de posição (`MathUtils.damp`) e o flicker contínuo a 120 Hz (e comportamento estático quando `reducedMotion === true`).
- Preserve todas as funções puras exportadas (`resolveActiveHeroLightPosition`, `computeHeroLanternFlicker`) e constantes públicas para não quebrar testes existentes.

---

## Verificação e Medição de Performance

1. **Testes unitários:** crie `apps/web/src/visual/effects/tests/doorGlowDecals.test.ts` testando o mapeamento de portas abertas/fechadas para instâncias, intensidades distintas, escala proporcional ao `tileSize` e fases determinísticas.
2. **Lint, formatação e build:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --fix apps/web/src/gameTable/GameBoardCanvas.tsx apps/web/src/visual/effects/ActiveHeroLight.tsx apps/web/src/visual/effects/DoorGlowDecals.tsx apps/web/src/visual/effects/tests/doorGlowDecals.test.ts
   npx oxfmt apps/web/src/gameTable/GameBoardCanvas.tsx apps/web/src/visual/effects/ActiveHeroLight.tsx apps/web/src/visual/effects/DoorGlowDecals.tsx apps/web/src/visual/effects/tests/doorGlowDecals.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/gameTable/GameBoardCanvas.tsx apps/web/src/visual/effects/ActiveHeroLight.tsx apps/web/src/visual/effects/DoorGlowDecals.tsx apps/web/src/visual/effects/tests/doorGlowDecals.test.ts
   node --test apps/web/src/visual/effects/tests/doorGlowDecals.test.ts
   npm run build -w @vigilia/web
   ```
3. **Validação visual via `@Playwright` (aba própria via `browser_tabs`):**
   - Abra a Missão 4 em `http://localhost:5173`, confirme que as portas têm halo quente suave (mais intenso quando abertas), que a lanterna do herói ativo ilumina o entorno com flicker suave e que `window.__vigiliaPerf.getPointLightCount()` caiu em 4 luzes.
