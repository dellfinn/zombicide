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
import { Canvas } from '@react-three/fiber'
import {
  BoardRenderer,
  DEFAULT_REFERENCE_TEXTURES,
  createBoardFixture2x3,
} from './visual/board'

export function ScenePreview() {
  const tiles = createBoardFixture2x3(DEFAULT_REFERENCE_TEXTURES)

  return (
    <Canvas frameloop="demand" shadows camera={{ position: [0, 18, 12], fov: 40 }}>
      <BoardRenderer
        tiles={tiles}
        lighting={{ preset: 'medieval-warm', castShadows: true }}
        onBoundsChange={bounds => {
          // Consumido diretamente pelo CameraController
          console.debug('BoardBounds:', bounds)
        }}
      >
        {/* Filhos de outros módulos (Agente 03 Miniaturas, Agente 05 Navegação, etc.) */}
      </BoardRenderer>
    </Canvas>
  )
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

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/board/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações Conhecidas

- Apenas 6 faces (`1R`, `1V`, `2R`, `3R`, `5R`, `6R`) possuem imagem em `references/map/`. Faces sem arquivo (`4V`, `7V`, `8R`, `8V`, `9R`, `9V`) exibem o indicador visual `missing` até que o usuário forneça as imagens via `resolveReferenceTextures(extras)`.
- As faces `1V`, `2R` e `6R` são recortes parciais (`349×282`). Conforme `references/map/README.md`, suas proporções originais são preservadas e a faixa inferior ausente é sinalizada sem preenchimento inventado.
- Não possui teste WebGL headless próprio; a renderização WebGL depende de montagem em um `<Canvas>` durante a integração.

## Integração Pendente

- Conectar `BoardRenderer` à cena principal em `apps/web/src/main.tsx` (arquivo compartilhado, fora do escopo desta branch) junto com:
  - `CameraController` (consumindo `BoardBounds` via `onBoundsChange`),
  - Overlays de navegação (usando `buildBoardZonesWorldBounds` / `ZoneWorldBounds` em `Y ∈ [0.02, 0.06]`),
  - Miniaturas de sobreviventes e inimigos (apoiadas em `Y = 0` nos centros retornados por `ZoneWorldBounds`).

O preset opcional `twilight` combina luz ambiente fria e luz direcional quente. A mesa de jogo acrescenta luz local às primeiras quatro portas da missão e preserva as imagens originais. Outras visualizações mantêm o preset anterior.
