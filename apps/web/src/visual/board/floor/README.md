# Floor Composition Resolver (`apps/web/src/visual/board/floor`)

Camada pura e determinística de composição visual de piso do tabuleiro. Transforma o grafo montado pelo motor (`AssembledBoardResult`) em um `BoardFloorPlan` padronizado, auditável e livre de dependências de DOM, React ou Three.js.

## Responsabilidade

- Definir o contrato TypeScript compartilhado (`BoardFloorPlan`, `ZoneFloorSpec`, `EdgeTransitionSpec`, `FloorDecalPlacement`, `DoorExclusionZone`, `FloorTextureManifest`).
- Fornecer o catálogo canônico `DEFAULT_FLOOR_MANIFEST` (12 variantes PBR + 6 decalques) e validação rigorosa de schema via `parseFloorManifest`.
- Resolver deterministicamente (via hash FNV-1a 32-bit, zero `Math.random()`) a composição visual de cada zona em ordem canônica row-major `(globalY, globalX)`:
  - **Coerência de cômodos (`roomGroupId`)**: zonas `building` ligadas por conexões `open` formam um componente conexo (BFS) que compartilha `roomGroupId` e `materialFamily` (`wood-planks` ou `interior-stone`).
  - **Anti-repetição ortogonal**: exclui variantes já usadas pelos vizinhos oeste `(globalX - 1, globalY)` e norte `(globalX, globalY - 1)` sempre que o pool elegível possuir ao menos 2 opções.
  - **Simetria D4**: atribui deterministicamente `rotationDeg` (`0 | 90 | 180 | 270`) e espelhamentos `flipX` / `flipY` respeitando `allowMirror` da variante.
  - **Gramática rígida de transições (`EdgeTransitionSpec`)**: classifica cada aresta interna (uma única vez por par canônico) e cada borda externa (`outer-bevel-border`), registrando `DoorExclusionZone` em todas as portas (`radiusZones = 0.42` externas, `0.35` internas).
  - **Decalques com exclusão de portas**: gera 0–2 decalques por zona dentro de `offsetU/V ∈ [-0.35, 0.35]`, descartando candidatos dentro de qualquer `DoorExclusionZone`.
- Auditar todas as invariantes com `validateFloorPlan(plan, assembledBoard, manifest?)`.

## Contrato Vertical 3D

- Superfície caminhável principal: `FLOOR_SURFACE_Y = 0` (`BOARD_SURFACE_Y`)
- Camada de decalques: `FLOOR_DECAL_Y = 0.004`
- Soleiras, degraus e frisos de transição: `Y ∈ [0, 0.016]` (`FLOOR_TRANSITION_MAX_Y = 0.016`), estritamente abaixo de `FLOOR_NAVIGATION_OVERLAY_MIN_Y = 0.02`.

## Contratos Públicos (`index.ts`)

- **Constantes**: `FLOOR_SURFACE_Y`, `FLOOR_DECAL_Y`, `FLOOR_TRANSITION_MAX_Y`, `FLOOR_NAVIGATION_OVERLAY_MIN_Y`, `EXTERIOR_DOOR_EXCLUSION_RADIUS`, `INTERIOR_DOOR_EXCLUSION_RADIUS`, `FLOOR_DECAL_MAX_OFFSET`, `DEFAULT_FLOOR_MANIFEST`, `FLOOR_MANIFEST_PUBLIC_PATH`, `RESERVED_FLOOR_VARIANT_IDS`, `RESERVED_FLOOR_DECAL_IDS`, `FNV1A_32_OFFSET_BASIS`, `FNV1A_32_PRIME`.
- **Funções puras**:
  - `parseFloorManifest(raw)`
  - `getEligibleVariantsForCategory(category, manifest?, materialFamily?)`
  - `fnv1a32(input, seed?)`
  - `resolveBoardFloorPlan({ missionId, assembledBoard, manifest?, seedOffset? })`
  - `validateFloorPlan(plan, assembledBoard, manifest?)`
- **Tipos**: `FloorRenderMode`, `FloorCategory`, `MaterialFamily`, `EdgeTransitionKind`, `ZoneFloorSpec`, `DoorExclusionZone`, `EdgeTransitionSpec`, `FloorDecalPlacement`, `BoardFloorPlan`, `FloorTextureManifest`, `FloorVariantSpec`, `FloorDecalSpec`, `FloorPlanValidationResult`, `FloorPlanViolation`.

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/board/floor/tests/floor-resolver.test.ts
npm run build -w @vigilia/web
```
