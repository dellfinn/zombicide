# TASK_FLOORS_04_RENDERER_INTEGRATION — Camada 3D de Estradas Interconectadas no Tabuleiro

## Contexto

Leia `AGENTS.md` e `apps/web/src/visual/board/modular/README.md` antes de começar.
As referências visuais aprovadas estão salvas em:

- `references/floors/concept_roads_sheet.jpg`
- `references/floors/concept_interiors_sheet.jpg`
- `references/floors/concept_isometric_preview.jpg`

Use um **git worktree dedicado** na branch `feat/floors-renderer-integration`.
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
4. **Camadas verticais 3D (invariantes):**
   - Corpo físico: `Y ∈ [-tileThickness, -0.002]`
   - Piso base PBR (`ModularZoneMesh`): `Y = 0`
   - **Camada de estradas interconectadas (`RoadNetworkLayer`)**: `Y = 0.0015` (acima da base, abaixo dos decalques)
   - Decalques (`FloorDecalLayer`): `Y = 0.004`
   - Transições (`EdgeTransitionLayer`): `Y ∈ [0, 0.016]`
   - Overlays de navegação: `Y >= 0.02`
5. **Resiliência antes do merge:** se algum arquivo `.webp` em `/textures/floor/roads/` ainda não existir em disco no worktree deste agente, a camada deve fazer fallback silencioso (não quebrar a cena nem gerar erro fatal).

## Propriedade Exclusiva de Arquivos

**Permitido criar/editar:**

- `apps/web/src/visual/board/modular/roadOverlayMath.ts` (novo — funções puras testáveis em Node sem WebGL)
- `apps/web/src/visual/board/modular/RoadNetworkLayer.tsx` (novo — camada R3F resiliente)
- `apps/web/src/visual/board/modular/ModularFloorRenderer.tsx` (montar `<RoadNetworkLayer />`)
- `apps/web/src/visual/board/modular/index.ts` (exportar `RoadNetworkLayer` e helpers de `roadOverlayMath`)
- `apps/web/src/visual/board/modular/tests/road-network-layer.test.ts` (novo)

**NÃO tocar em:**

- `tools/floor-pipeline/**` (Agentes 1 e 2)
- `apps/web/public/textures/**` (Agentes 1 e 2)
- `apps/web/src/visual/board/floor/**` (Agente 3)
- `apps/web/src/visual/board/modular/InteriorWallLayer.tsx` ou `interiorWallLayout.ts`

## Requisitos Detalhados

1. Crie `apps/web/src/visual/board/modular/roadOverlayMath.ts`:
   - Reexporta/define `ROAD_NETWORK_Y = 0.0015`, `ROAD_TEXTURE_BASE_URL = '/textures/floor/roads'` e os 6 `ROAD_VARIANT_IDS`.
   - Função pura `computeRoadNetworkPlacements(plan: BoardFloorPlan, boardMetrics: BoardGridMetrics, gridSize: number, seed?: number)` que calcula a posição `[worldX, ROAD_NETWORK_Y, worldZ]`, rotação `rotationY` em radianos (compatível com plano Three.js `rotation={[-Math.PI / 2, 0, rotationZ]}`), largura/profundidade (`cellSize`), `variantId` e URLs PBR de cada zona externa (`street`, `spawn`, `exit`) usando a máscara de adjacência N/E/S/W (respeitando paredes `cutaway-wall-trim` entre ruas).
2. Crie `apps/web/src/visual/board/modular/RoadNetworkLayer.tsx`:
   - Carrega texturas PBR (`albedo` em `SRGBColorSpace`, `normal` e `roughness` em `NoColorSpace`) com `THREE.TextureLoader`, cache por variante, `polygonOffset`, `depthWrite: false` (ou fallback transparente se a imagem falhar no load, sem erro não tratado no console).
   - `raycast={() => null}` para nunca interferir em cliques nas zonas ou miniaturas.
   - Compatível com `frameloop="demand"` (chama `invalidate()` quando as texturas carregam) e `dispose()` limpo no unmount.
3. Integre `<RoadNetworkLayer plan={plan} boardMetrics={boardMetrics} gridSize={resolvedGridSize} sharedUnitPlane={sharedResources.unitPlane} receiveShadow={receiveShadow} />` em `ModularFloorRenderer.tsx`, logo após `ModularZoneMesh` e antes de `FloorDecalLayer`.
4. Escreva testes unitários em `apps/web/src/visual/board/modular/tests/road-network-layer.test.ts` validando:
   - `ROAD_NETWORK_Y === 0.0015` (estritamente entre `0` e `0.004`).
   - Posição XZ alinhada com `globalZoneCoordToWorldXZ`.
   - Rotações ortogonais corretas para reta, curva, T, cruzamento e fim de rua.
   - Ignora zonas internas (`building`, `corridor`, `vault`).
   - URLs válidas sob `/textures/floor/roads/road_`.

## Verificação

```bash
export PATH="$HOME/node24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/board/modular/tests/road-network-layer.test.ts
node --test apps/web/src/visual/board/modular/tests/modular-renderer.test.ts
node --test apps/web/src/visual/board/modular/tests/interior-wall-layout.test.ts
npm run build -w apps/web
```
