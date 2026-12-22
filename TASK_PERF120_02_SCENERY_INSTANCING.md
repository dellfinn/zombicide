# TASK_PERF120_02_SCENERY_INSTANCING — Instancing de Muralhas e Props Estáticos do Tabuleiro

## Contexto

Estamos executando a iniciativa **120 FPS Estáveis na Web sem Perda de Qualidade Gráfica ou Atmosfera** no repositório `/Volumes/SSD/Projects/zombicide`.

**Baseline real medido na Missão 4 (Quest 4 · Famine, 1440×813, dpr=1, Apple M4 / ANGLE Metal):**
- Draw calls reais por frame: **2.549** (pico 2.589), sendo apenas **4** instanced
- Tempo de CPU apenas submetendo draw calls (`cpuDrawSpanMs`): **8,44 ms** (orçamento para 120 FPS = **8,33 ms**)
- Causa nesta frente: `apps/web/src/visual/effects/Scenery.tsx` renderiza cada segmento de muralha (`worldWalls`) e cada prop de tile (`layout.props`) montando um `<GltfPieceModel />` separado, que executa `cloneSkinnedGltfScene` e gera draw calls individuais (multiplicados por 3 passes: shadow map + N8AO + cor).

### Regras Obrigatórias do Projeto
- Leia `AGENTS.md` e `apps/web/README.md` antes de alterar código.
- **Git Worktree dedicado:** crie um worktree separado em `../zombicide-wt-perf120-02` na branch `feat/perf120-02-scenery-instancing` a partir de `main`. **Nunca** faça `git checkout` na árvore principal nem toque nos arquivos não relacionados em `tools/`.
- **Qualidade visual inegociável:** **0% de perda gráfica**. Todas as muralhas e props de todos os tiles devem aparecer na posição, orientação, escala, sombra e material exatamente idênticos ao original.
- **Ferramentas:** use `@Git` para operações Git, `@codebase-memory-mcp` para rastrear símbolos, `@Playwright` em aba própria (`browser_tabs`) para validação visual em `http://localhost:5173`.
- **Qualidade de código:** rode `npx oxlint --fix`, `npx oxfmt`, `npx oxlint --deny-warnings --format=agent` (proibido silenciar lint/TS), `npm run build -w @vigilia/web` e `node --test`.
- **Shell no macOS:** prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Commit final:** commite todas as alterações na sua branch usando Conventional Commits, sem merge automático na `main` e sem force push.

---

## Contrato Compartilhado (5 Agentes Paralelos)

| Agente | Branch | Escopo Exclusivo |
| --- | --- | --- |
| **Agente 1** | `feat/perf120-01-outskirts-instancing` | `OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx`, `outskirtsInstancing.ts` (novo) |
| **Agente 2 (esta task)** | `feat/perf120-02-scenery-instancing` | `Scenery.tsx`, `sceneryInstancing.ts` (novo), `scenery-instancing.test.ts` (novo) |
| **Agente 3** | `feat/perf120-03-shadows-post-atmosphere` | `BoardLighting.tsx`, `SceneEnvironmentAndPost.tsx`, `Atmosphere.tsx`, `atmosphereShaders.ts`, `shadowUpdateController.ts` (novo) |
| **Agente 4** | `feat/perf120-04-canvas-lights-loop` | `GameBoardCanvas.tsx`, `ActiveHeroLight.tsx`, `DoorGlowDecals.tsx` (novo) |
| **Agente 5** | `feat/perf120-05-horde-anim-and-benchmark` | `runtimeMetrics.ts`, `renderProfiler.ts`, `GltfEnemyModel.tsx`, `enemyAnimationScheduler.ts` (novo), `tests/perf-120fps-benchmark.spec.ts` (novo) |

- **Proibido editar barrels compartilhados** (`apps/web/src/visual/effects/index.ts`).
- **Props públicas preservadas:** `Scenery` mantém exatamente `SceneryProps` (`tiles`, `tileSize`).

---

## Ownership Exclusivo de Arquivos

### Permitido editar / criar
- `apps/web/src/visual/effects/Scenery.tsx`
- `apps/web/src/visual/effects/sceneryInstancing.ts` (criar)
- `apps/web/src/visual/effects/tests/scenery-instancing.test.ts` (criar)

### PROIBIDO tocar
- `apps/web/src/visual/effects/GltfPieceModel.tsx` (usado por outros componentes dinâmicos)
- `apps/web/src/visual/effects/tileArchitecture.ts` (apenas leitura)
- `apps/web/src/visual/effects/OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx` (Agente 1)
- `apps/web/src/visual/effects/Atmosphere.tsx`, `SceneEnvironmentAndPost.tsx` (Agente 3)
- `apps/web/src/gameTable/GameBoardCanvas.tsx` (Agente 4)
- `apps/web/src/perf/*`, `apps/web/src/visual/enemies/*` (Agente 5)
- `tools/*` (alterações locais não relacionadas)

---

## Requisitos Detalhados

### 1. Criar motor de instancing para o cenário do tabuleiro (`sceneryInstancing.ts`)
- Inspecione `apps/web/src/visual/effects/GltfPieceModel.tsx` (`wrapGroundedScene`) e `apps/web/src/visual/effects/tileArchitecture.ts` para replicar **exatamente** o cálculo de centralização XZ e apoio no chão (`box.min.y`) feito hoje por `GltfPieceModel`.
- Crie funções puras em `sceneryInstancing.ts`:
  - `collectSceneryInstanceGroups(tiles, tileSize)`: coleta todas as muralhas (`collectBoardWallsWorld`) e todos os props de todos os `activeTiles` (com transformação de tile `tileCoordToWorldCenter` + `quarterTurnToRadians(tile.orientation)` + `resolvePropPlacementLocal`), agrupando por `previewPath` (URL do GLB).
  - `extractGroundedStaticSubmeshes(gltfScene)`: calcula o bounding box do template uma única vez, centraliza em XZ e apoia em `minY = 0` (idêntico a `wrapGroundedScene`), e extrai cada `THREE.Mesh` estático com sua `localMatrix` acumulada, `geometry`, `material`, `castShadow`, `receiveShadow`.
  - `buildInstancedSceneryMeshes(submeshes, transforms)`: cria **um `THREE.InstancedMesh` por submesh** com todas as transformações do grupo (`position`, `rotationY`, `scale` — suportando tanto escala escalar quanto escala `[sx, sy, sz]` usada por `wall.scale`), `matrixAutoUpdate = false`, `frustumCulled = true` (com `computeBoundingSphere()` / `computeBoundingBox()` atualizados para não sumir em frustum culling!).

### 2. Atualizar `Scenery.tsx` para usar `InstancedMesh`
- Carregue cada asset GLB único uma única vez usando `loadGltfAsset(resolveAssetUrl(previewPath))` de `../assets` (sem `cloneSkinnedGltfScene`).
- Renderize os grupos instanciados e chame `invalidate()` ao concluir o carregamento.
- Garanta `dispose()` limpo apenas dos `InstancedMesh` ao trocar de missão/tiles (sem destruir geometrias/materiais compartilhados do cache global `loadGltfAsset`).
- Preserve `memo` em `Scenery` e garanta que nenhuma alocação `new THREE.*` ocorra em `useFrame` (nem precisa de `useFrame`, pois o cenário é 100% estático).

---

## Verificação e Medição de Performance

1. **Testes unitários:** crie `apps/web/src/visual/effects/tests/scenery-instancing.test.ts` validando:
   - Agrupamento correto de muralhas e props em múltiplos tiles com rotações 0/90/180/270 graus.
   - Composição exata de matriz (posição mundial, rotação Y, escala não-uniforme das muralhas).
   - Grounding correto (`minY === 0`, centro XZ em `0`).
   - Contagem de `InstancedMesh` muito menor que o número de placements individuais.
2. **Lint, formatação e build:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --fix apps/web/src/visual/effects/Scenery.tsx apps/web/src/visual/effects/sceneryInstancing.ts apps/web/src/visual/effects/tests/scenery-instancing.test.ts
   npx oxfmt apps/web/src/visual/effects/Scenery.tsx apps/web/src/visual/effects/sceneryInstancing.ts apps/web/src/visual/effects/tests/scenery-instancing.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/effects/Scenery.tsx apps/web/src/visual/effects/sceneryInstancing.ts apps/web/src/visual/effects/tests/scenery-instancing.test.ts
   node --test apps/web/src/visual/effects/tests/scenery-instancing.test.ts
   npm run build -w @vigilia/web
   ```
3. **Validação visual via `@Playwright` (aba própria via `browser_tabs`):**
   - Abra a Missão 4 em `http://localhost:5173`, verifique visualmente todas as muralhas e props sobre os tiles (sem deslocamento, sem rotação invertida, sem sumiço ao fazer pan/zoom) e registre a queda de draw calls no resumo final.
