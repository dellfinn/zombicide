# Board Renderer (`apps/web/src/visual/board`)

Renderizador tridimensional modular do tabuleiro em React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7), alinhado ao **Contrato Compartilhado 3D** do projeto e às referências reais em `references/map/`.

## Responsabilidade

- Renderizar peças modulares quadradas de tabuleiro (`BoardRenderer` e `BoardTile`) com suporte a qualquer dimensão de grade (`1×2`, `2×2`, `2×3`, `3×3`, etc.) centralizada em `(0, 0, 0)`.
- Garantir o contrato de camadas verticais:
  - Topo físico das peças exatamente em `Y = 0` (`BOARD_SURFACE_Y = 0`).
  - Espessura física das peças em `Y ∈ [-0.16, 0]` (`DEFAULT_TILE_THICKNESS = 0.16`).
  - Espaço livre acima (`Y ∈ [0.02, 0.06]`) para overlays de navegação e `Y = 0` para apoio das miniaturas.
- Aplicar rotações em quartos de volta (`QuarterTurn = 0 | 90 | 180 | 270`, sentido horário olhando de `+Y` para baixo, convertido via `-(rotation * Math.PI) / 180`), mantendo compatibilidade direta com `packages/engine/board/`.
- Carregar texturas com cache compartilhado, carregamento progressivo, preservação de proporção original em recortes parciais (`1V`, `2R`, `6R` em `349×282` sem esticar nem inventar áreas ausentes), indicador visual claro para estados `loading`, `missing` e `error`, e `dispose()` controlado ao desmontar ou trocar a configuração do tabuleiro.
- Fornecer iluminação medieval quente configurável (`BoardLighting`) com sombras suaves e suporte a `frameloop="demand"`.
- Funcionar offline-first (sem dependência de servidor).

## Contratos Públicos (`index.ts`)

### Constantes do Contrato 3D

- `DEFAULT_TILE_SIZE = 5`
- `DEFAULT_TILE_THICKNESS = 0.16`
- `BOARD_SURFACE_Y = 0`
- `NAVIGATION_OVERLAY_MIN_Y = 0.02`
- `NAVIGATION_OVERLAY_MAX_Y = 0.06`
- `MINIATURE_BASE_Y = 0`

### Tipos principais

- `WorldVec3`, `ZoneWorldBounds`, `BoardBounds`, `BoardGridMetrics`
- `QuarterTurn`, `PlacedTile`, `TileDefinition`, `AssembledZoneLayout` (reexportados de `packages/engine/board/types`)
- `BoardTileData` (`id`, `face`, `coord`, `orientation`, `textureRef`, `size`/`dimension`, `loadingState`, `gridSize`, `isPartialReference`)
- `TileTextureLoadingState` (`'idle' | 'loading' | 'loaded' | 'missing' | 'error'`)
- `BoardLightingConfig`, `BoardLightingPreset` (`'medieval-warm' | 'torchlight' | 'neutral-inspection'`)
- `BoardTileInteractionEvent`, `BoardTileLoadingChangeEvent`

### Funções puras

- `quarterTurnToRadians`, `normalizeQuarterTurn`, `resolveTileSize`
- `computeBoardGridMetrics`, `computeBoardBounds`
- `tileCoordToWorldCenter`, `worldToTileCoord`
- `rotateLocalCoord`, `unrotateLocalCoord`, `rotateLocalOffsetXZ`, `unrotateLocalOffsetXZ`
- `localZoneToWorldBounds`, `worldToLocalZone`, `buildBoardZonesWorldBounds`
- `computeTextureSurfaceLayout`

### Cache, Assets e Fixtures

- `createBoardTextureCache`, `createThreeTextureLoader`, `createThreeBoardTextureCache`
- `createPlaceholderTextureStore`
- `DEFAULT_REFERENCE_TEXTURES`, `resolveReferenceTextures`
- `REFERENCE_FACES_METADATA`, `createBoardFixture2x2`, `createBoardFixture2x3`, `createBoardFixture3x3`, `createBoardTilesFromPlacements`

### Componentes R3F

- `BoardRenderer` (aceita `children` para acoplar câmera, miniaturas, overlays e efeitos no mesmo `<Canvas>`)
- `BoardTile`
- `BoardLighting`

## Dependências

- `react` 19, `three` 0.180, `@react-three/fiber` 9.4 (já presentes em `apps/web/package.json`).
- Tipos de fronteira de `packages/engine/board/types`.
- Imagens de referência reais em `references/map/` (`1R`, `1V`, `2R`, `3R`, `5R`, `6R`).

## Exemplo de Uso

```tsx
import { Canvas } from "@react-three/fiber";
import { BoardRenderer, DEFAULT_REFERENCE_TEXTURES, createBoardFixture2x3 } from "./visual/board";

export function ScenePreview() {
  const tiles = createBoardFixture2x3(DEFAULT_REFERENCE_TEXTURES);

  return (
    <Canvas frameloop="demand" shadows camera={{ position: [0, 18, 12], fov: 40 }}>
      <BoardRenderer
        tiles={tiles}
        lighting={{ preset: "medieval-warm", castShadows: true }}
        onBoundsChange={(bounds) => {
          // Consumido diretamente pelo CameraController
          console.debug("BoardBounds:", bounds);
        }}
      >
        {/* Filhos de outros módulos (Agente 03 Miniaturas, Agente 05 Navegação, etc.) */}
      </BoardRenderer>
    </Canvas>
  );
}
```

## Eventos Consumidos e Produzidos

- **Consumidos (props)**:
  - `tiles: readonly BoardTileData[]`
  - `lighting?: BoardLightingConfig | false`
  - `textureCache?: BoardTextureCache<THREE.Texture>`
- **Produzidos (callbacks tipados, sem regras de negócio)**:
  - `onBoundsChange(bounds: BoardBounds)` — emite limites mundiais atualizados para `CameraController` e overlays.
  - `onTileClick(event: BoardTileInteractionEvent)` — emite intenção de clique em uma peça com coordenada mundial.
  - `onTileHover(event: BoardTileInteractionEvent | null)` — emite hover/saída de ponteiro.
  - `onTileLoadingStateChange(event: BoardTileLoadingChangeEvent)` — notifica transições `idle | loading | loaded | missing | error`.

## Modo Duplo (`'reference-scan'` vs `'modular-pbr'`)

O `BoardRenderer` suporta dois modos no mesmo espaço coordenado (`BoardBounds`, `BoardLighting` e `children` compartilhados):

- **`'reference-scan'`** (padrão quando `floorPlan` é omitido, garantindo 100% de retrocompatibilidade): renderiza as texturas oficiais digitalizadas via `BoardTile`.
- **`'modular-pbr'`** (padrão automático quando `floorPlan` é fornecido, ou explícito via `renderMode="modular-pbr"`): delega a superfície para `ModularFloorRenderer` (3 camadas verticais: piso PBR em `Y = 0`, decalques em `Y = 0.004` e transições arquitetônicas em `Y ∈ [0, 0.016]`, estritamente abaixo de `NAVIGATION_OVERLAY_MIN_Y = 0.02`).

Props opcionais adicionadas ao `BoardRenderer`:

- `renderMode?: FloorRenderMode` (`'modular-pbr' | 'reference-scan'`)
- `floorPlan?: BoardFloorPlan` (produzido por `resolveBoardFloorPlan`)
- `floorManifest?: FloorTextureManifest` (manifesto carregado de `/textures/floor/manifest.json`)
- `onModularTextureStateChange?: (event: ModularTextureStateEvent) => void`

O barrel `apps/web/src/visual/board/index.ts` reexporta diretamente os módulos `./floor` (resolvedor, validador, catálogo e tipos canônicos) e `./modular` (`ModularFloorRenderer`, `layoutMath` e `pbrMaterialPool`).

## Cena de Catálogo / Estresse (`preview-floor-catalog.html`)

Página standalone para inspeção visual e regressão automatizada em `http://localhost:5173/preview-floor-catalog.html`:

- Tabuleiro determinístico `2×2` (`36` zonas) com peças rotacionadas em `0°`, `90°`, `180°` e `270°` exercitando simultaneamente `street ↔ street (open)`, `street ↔ building (door/wall)`, `building ↔ building (open/door/wall)` com coerência de cômodo, `stairs`, `vault`, `corridor`, `spawn` e `exit`.
- Query params suportados:
  - `?view=ortho|iso`
  - `?lighting=neutral-inspection|medieval-warm|twilight`
  - `?mode=modular-pbr|reference-scan`
- Expõe `window.__FLOOR_CATALOG_METRICS__` com `{ ready, renderMode, zoneCount, transitionCount, doorExclusionCount, decalCount, validationPassed, loadedTextures, failedTextures }`.

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/board/floor/tests/*.test.ts apps/web/src/visual/board/modular/tests/*.test.ts apps/web/src/visual/board/tests/*.test.ts
npm run build -w @vigilia/web
# Com npm run dev ativo em background:
npx playwright test tests/floor-visual-regression.spec.ts
```

## Limitações Conhecidas

- As 18 faces oficiais (`1R`–`9V`) estão em `references/map/tiles/`; eventuais faces sem textura cadastrada exibem o indicador visual `missing` até serem fornecidas via `resolveReferenceTextures(extras)`.
- A renderização WebGL depende de montagem em um `<Canvas>` e é auditada pela suíte Playwright (`tests/floor-visual-regression.spec.ts`).

## Integração Pendente

- Conectar `renderMode="modular-pbr"` como opção selecionável na cena principal (`apps/web/src/main.tsx` / `apps/web/src/GameTable3D.tsx`, fora do escopo desta branch).

O preset opcional `twilight` combina luz ambiente fria e luz direcional quente. A mesa de jogo acrescenta luz local às primeiras quatro portas da missão e preserva as imagens originais. Outras visualizações mantêm o preset anterior.
