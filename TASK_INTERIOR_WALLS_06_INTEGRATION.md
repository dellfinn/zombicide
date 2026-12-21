# TASK_INTERIOR_WALLS_06_INTEGRATION — Integração das Paredes Internas 3D no Tabuleiro Modular

## Context

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/board/modular/README.md` antes de alterar código.
- Use um git worktree dedicado com branch própria `feat/interior-walls-integration` (nunca faça `git checkout` na árvore principal).
- Preserve intactos todos os arquivos locais não relacionados (especialmente `.agents/skills/parallel-task-dispatcher/`).
- Respeite a arquitetura: regras puras em `packages/engine` (não mexer), cena/renderização 3D em `apps/web/src/visual/board/modular/`.
- Use `@Git` para commit final em Conventional Commits (sem merge automático na `main` e sem force push).

## Shared Contract (Idêntico para todos os 6 agentes)

- **Escala do tabuleiro:** `DEFAULT_TILE_SIZE = 5.0`, `DEFAULT_GRID_SIZE = 3` → **1 célula = `1.6667` m** (`cellSize = boardMetrics.tileSize / gridSize`).
- **Base de URL dos modelos:** `INTERIOR_WALL_MODEL_BASE_URL = '/models/interior-walls'`.
- **Peças reservadas (produzidas em paralelo pelos Agentes 1–5):**
  - `interior_wall_straight.glb` (1.667 m × 0.22 m × 0.62 m, centro em XY, base Y = 0)
  - `interior_wall_doorway.glb` (1.667 m × 0.22 m × 0.82 m, centro em XY, base Y = 0)
  - `interior_wall_arch.glb` (1.667 m × 0.22 m × 0.82 m, centro em XY, base Y = 0)
  - `interior_wall_corner.glb` (pivô no centro do pilar em `(0, 0, 0)`, braços em `+X` e `+Z` no Three.js, base Y = 0)
  - `interior_wall_window.glb` (1.667 m × 0.22 m × 0.62 m, centro em XY, base Y = 0)
- **Materiais compartilhados:** todos os 5 GLBs usam nomes `Mat_Outskirts_*` compatíveis com `applyOutskirtsThemeMaterials` (`apps/web/src/visual/effects/outskirtsMaterials.ts`), preservando `aoMap` assado.

## Exclusive File Ownership

**Allowed to edit/create:**

- `apps/web/src/visual/board/modular/interiorWallLayout.ts` (novo — lógica pura e determinística, sem React/Three.js)
- `apps/web/src/visual/board/modular/InteriorWallLayer.tsx` (novo — componente React Three Fiber)
- `apps/web/src/visual/board/modular/ModularFloorRenderer.tsx` (editar para montar `<InteriorWallLayer />`)
- `apps/web/src/visual/board/modular/index.ts` (exportar novos símbolos públicos se apropriado)
- `apps/web/src/visual/board/modular/tests/interior-wall-layout.test.ts` (novo — testes de regressão)

**Do NOT touch:**

- Qualquer arquivo em `tools/blender-interior-walls/` ou `apps/web/public/models/interior-walls/`
- `apps/web/src/visual/effects/outskirtsLayout.ts`
- `packages/engine/`

## Detailed Requirements

1. **`interiorWallLayout.ts` (puro e determinístico, zero `Math.random`):**
   - Exporte `INTERIOR_WALL_MODEL_BASE_URL = '/models/interior-walls'` e `INTERIOR_WALL_MODELS` listando os 5 arquivos `.glb`.
   - Exporte `computeInteriorWallPlacements(transitions, boardMetrics, gridSize, seed?)`:
     - Mapeia cada `EdgeTransitionSpec`:
       - `'cutaway-wall-trim'` → alterna deterministicamente (via FNV-1a do `edgeKey`) entre `interior_wall_straight.glb` (~70%) e `interior_wall_window.glb` (~30%).
       - `'interior-wall-trim'` → `interior_wall_straight.glb`.
       - `'door-threshold-step'` e `'interior-door-threshold'` → `interior_wall_doorway.glb`.
       - `'interior-arch'` → `interior_wall_arch.glb`.
       - Ignora `'seamless-blend'`, `'stairs-module'` e `'outer-bevel-border'`.
     - Calcula `position: [worldX, 0, worldZ]`, `rotationY` (`0` para `horizontal`, `Math.PI / 2` para `vertical`), e `scaleX = cellSize / 1.6667` (para escalar proporcionalmente a qualquer `tileSize`/`gridSize`).
     - Detecta **vértices de canto em L** onde exatamente duas arestas de parede perpendiculares se encontram no mesmo vértice da grade, emitindo um placement de `interior_wall_corner.glb` com a rotação exata (`0`, `±Math.PI/2`, `Math.PI`) alinhando os braços `+X`/`+Z` às duas paredes incidentes.
2. **`InteriorWallLayer.tsx` (React Three Fiber):**
   - Carrega os modelos `.glb` com `useGLTF` dentro de `Suspense` + ErrorBoundary por modelo (se um `.glb` ainda não existir em disco antes do merge das 5 branches, faz fallback silencioso sem quebrar a cena).
   - Clona a cena com `SkeletonUtils`/`.clone(true)`, aplica `applyOutskirtsThemeMaterials` (preservando `aoMap`), ativa `castShadow` e `receiveShadow`, e respeita `frameloop="demand"` (`invalidate()`).
   - Não interfere em `pointerEvents`/raycast de clique das zonas do tabuleiro (`raycast={() => null}` nas paredes decorativas para nunca bloquear cliques de movimento/porta).
3. **`ModularFloorRenderer.tsx`:**
   - Monte `<InteriorWallLayer transitions={plan.transitions} boardMetrics={boardMetrics} gridSize={resolvedGridSize} receiveShadow={receiveShadow} castShadow={castShadow} />` logo após `<EdgeTransitionLayer />`.
4. **Testes de regressão (`tests/interior-wall-layout.test.ts`):**
   - Determinismo 100% (mesmo input → mesmo output).
   - Mapeamento correto de cada `EdgeTransitionKind` (`cutaway-wall-trim`, `interior-wall-trim`, `door-threshold-step`, `interior-door-threshold`, `interior-arch`, ignorando `seamless-blend` e `outer-bevel-border`).
   - Detecção de cantos em L com rotação ortogonal exata.
   - Base sempre em `Y = 0` e URLs válidas começando em `/models/interior-walls/interior_wall_`.

## Verification Steps

1. Execute:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx tsx --test apps/web/src/visual/board/modular/tests/interior-wall-layout.test.ts
   ./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json
   ```
2. Commit via `@Git` na branch `feat/interior-walls-integration`: `feat(board): integrate modular 3D interior walls into ModularFloorRenderer`.
