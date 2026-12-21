# TASK_FLOORS_03_ROAD_AUTOTILING — Solver Puro de Auto-Tiling das Estradas

## Contexto

Leia `AGENTS.md` e `apps/web/src/visual/board/floor/README.md` antes de começar.
As referências visuais aprovadas estão salvas em:

- `references/floors/concept_roads_sheet.jpg`
- `references/floors/concept_isometric_preview.jpg`

Use um **git worktree dedicado** na branch `feat/floors-road-autotiling`.
Não altere arquivos fora do escopo exclusivo deste agente.

## Contrato Compartilhado (Shared Contract)

Todas as 4 frentes de `FLOORS` seguem exatamente estes identificadores, caminhos e convenções:

1. **Base URL pública das estradas:** `/textures/floor/roads`
2. **6 IDs reservados de estrada modular (`RoadVariantId`):**
   - `road_cobble_straight` (`N | S`)
   - `road_cobble_curve` (`E | S`)
   - `road_cobble_tee` (`E | W | S`)
   - `road_cobble_cross` (`N | E | S | W`)
   - `road_cobble_to_dirt` (`N` pedra → `S` terra)
   - `road_cobble_moss_alley` (`N | S`)
3. **Arquivos PBR por variante:**
   - `/textures/floor/roads/<id>_albedo.webp`
   - `/textures/floor/roads/<id>_normal.webp`
   - `/textures/floor/roads/<id>_roughness.webp`
4. **Bitmask cardinal de adjacência (`N=1, E=2, S=4, W=8`):**
   - Uma zona externa elegível (`street`, `spawn`, `exit`) conecta-se a um vizinho ortogonal quando esse vizinho também é zona externa elegível (sem parede sólida separando-os).
5. **Determinismo:** função 100% pura, sem React, sem Three.js, sem `Math.random()`.

## Propriedade Exclusiva de Arquivos

**Permitido criar/editar:**

- `apps/web/src/visual/board/floor/roadAutoTile.ts` (novo)
- `apps/web/src/visual/board/floor/tests/road-autotile.test.ts` (novo)

**NÃO tocar em:**

- `tools/floor-pipeline/**` (Agentes 1 e 2)
- `apps/web/public/textures/**` (Agentes 1 e 2)
- `apps/web/src/visual/board/floor/resolver.ts`, `catalog.ts`, `types.ts`, `validator.ts` (para manter zero conflitos e compatibilidade total com os testes atuais)
- `apps/web/src/visual/board/modular/**` (Agente 4)

## Requisitos Detalhados

1. Crie `apps/web/src/visual/board/floor/roadAutoTile.ts` exportando:
   - `ROAD_TEXTURE_BASE_URL = '/textures/floor/roads'`
   - `ROAD_VARIANT_IDS` (`as const` com os 6 IDs exatos do Contrato Compartilhado)
   - `type RoadVariantId`
   - `MASK_NORTH = 1`, `MASK_EAST = 2`, `MASK_SOUTH = 4`, `MASK_WEST = 8`
   - `interface RoadTilePlacement`:
     - `zoneId: string`
     - `globalX: number`
     - `globalY: number`
     - `mask: number` (0..15)
     - `variantId: RoadVariantId`
     - `rotationDeg: 0 | 90 | 180 | 270`
     - `albedoUrl: string`
     - `normalUrl: string`
     - `roughnessUrl: string`
   - `resolveRoadTileFromMask(mask: number, zoneKey: string, seed?: number): { variantId: RoadVariantId; rotationDeg: 0 | 90 | 180 | 270 }`
   - `computeRoadAutoTiles(plan: BoardFloorPlan, seed?: number): readonly RoadTilePlacement[]`
2. Regras de mapeamento da máscara de 4 bits (assumindo rotação horária em graus no plano top-down):
   - **4 vizinhos (`N|E|S|W`):** `road_cobble_cross`, `rotationDeg: 0`.
   - **3 vizinhos (T-junction):** `road_cobble_tee` com rotação exata para abrir os 3 lados conectados (`E|S|W -> 0`, `S|W|N -> 90`, `W|N|E -> 180`, `N|E|S -> 270`).
   - **2 vizinhos opostos (`N|S` ou `E|W`):** alternância determinística por hash FNV-1a (`zoneKey`, `seed`) entre `road_cobble_straight` (~80%) e `road_cobble_moss_alley` (~20%), com `0` para `N|S` e `90` para `E|W`.
   - **2 vizinhos adjacentes (curva 90°):** `road_cobble_curve` rotacionada para alinhar os conectores base `E|S` (`E|S -> 0`, `S|W -> 90`, `W|N -> 180`, `N|E -> 270`).
   - **1 vizinho (fim de rua):** `road_cobble_to_dirt` rotacionada para que a parte de pedra (`N`) aponte para o único vizinho conectado e a terra batida (`S`) aponte para a extremidade aberta.
   - **0 vizinhos (zona isolada):** `road_cobble_cross`, `rotationDeg: 0`.
3. Se uma zona de rua estiver em `plan.transitions` com `cutaway-wall-trim` entre duas zonas de rua, NÃO considere como conexão aberta.
4. Escreva testes completos em `apps/web/src/visual/board/floor/tests/road-autotile.test.ts` cobrindo:
   - Todos os 16 valores de máscara (0..15) retornando IDs válidos e rotações ortogonais exatas.
   - Determinismo (duas chamadas idênticas retornam resultado idêntico).
   - Distribuição aproximada de `road_cobble_moss_alley` vs `road_cobble_straight`.
   - Tabuleiro sintético com reta, curva, T, cruzamento e fim de rua (verificando que a parede entre duas ruas bloqueia a conexão).

## Verificação

```bash
export PATH="$HOME/node24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/board/floor/tests/road-autotile.test.ts
npm run build -w apps/web
```
