# Navigation View (`apps/web/src/visual/navigation/`)

Camada visual e interativa de navegação 3D em React Three Fiber para o tabuleiro do Vigília/Zombicide (cartões `C02` e `C06`). Consome diretamente os contratos de `packages/engine/navigation/`, `packages/engine/view/` e `packages/engine/board/`, sem duplicar regras de negócio nem mutar estado definitivo localmente.

## Responsabilidade

- Renderizar overlays de zonas, polígonos de seleção, destaque de destinos acessíveis, obstáculos/portas, visualização de caminho (`PathResult`), indicador de custo, alcance e linha de visão (`LineOfSightResult`) estritamente na faixa vertical `Y ∈ [0.02, 0.06]`.
- Tratar raycasting, hover e seleção de zona/porta respeitando o filtro de arraste da câmera (`isPointerDrag` / `DEFAULT_DRAG_THRESHOLD_PX = 5`), evitando seleção acidental durante pan/órbita (`C02`).
- Separar explicitamente os quatro sistemas de coordenadas com conversores puros: domínio (`ZoneId`, `col/row`, `localX/localY`), textura (`TextureUV [0..1]`), mundo 3D (`WorldVec3`) e ponteiro (`ScreenPoint` / `PointerNDC`).
- Fornecer tema configurável (verde = destino permitido, vermelho = bloqueio/alvo, amarelo = interação/porta, azul = seleção, branco = inspeção/hover) acompanhado de símbolos e padrões de acessibilidade (não depende apenas de cor).
- Emitir intenções multiplayer tipadas (`move`, `open_door`) via `NavigationIntentEmitter` sem alterar a posição definitiva local antes da confirmação do servidor.
- Exibir feedback visual e textual acessível para comandos recusados reutilizando `explainCommandRejection` de `packages/engine/view/`.
- Interpolar o deslocamento visual de miniaturas apenas entre posições confirmadas pelo servidor/domínio (`ConfirmedEntityMover`), apoiando a base em `Y = 0` e suportando `frameloop="demand"`.
- Reutilizar geometrias, materiais e texturas procedurais via `NavigationResourcePool` com `dispose()` automático ao desmontar e zero alocações dentro de `useFrame`.

## Contratos Públicos (`index.ts`)

- **Contrato Compartilhado 3D**: `DEFAULT_TILE_SIZE = 5`, `DEFAULT_TILE_THICKNESS = 0.16`, `NAVIGATION_LAYER_Y`, `WorldVec3`, `ZoneWorldBounds`.
- **Coordenadas (`coordinates.ts`)**: `quarterTurnToRadians`, `domainTileToWorldCenter`, `worldToDomainTile`, `domainZoneToWorldBounds`, `assembledLayoutToZoneBounds`, `rotateLocalCell`, `rotateTextureUV`, `textureUVToWorld`, `worldToTextureUV`, `screenToPointerNDC`, `pointerNDCToScreen`, `isPointerDrag`, `pointInZoneBounds`.
- **Tema e Acessibilidade (`theme.ts`)**: `DEFAULT_NAVIGATION_THEME`, `mergeNavigationTheme`, `getAccessibilityCue`, `getDoorAccessibilityCue`, `resolveRoleColor`.
- **Projeção Visual (`projection.ts`)**: `projectNavigationOverlays`.
- **Intenções e Feedback (`intents.ts`)**: `NavigationIntent`, `NavigationIntentEmitter`, `createNavigationIntentController`, `createRejectionFeedback`.
- **Interpolação Confirmada (`interpolation.ts`)**: `hasConfirmedZoneChanged`, `createConfirmedMovementTrack`, `sampleMovementTrack`, `sampleMovementTrackInto`, `getConfirmedRestingWorldPosition`.
- **Recursos WebGL (`resources.ts`)**: `NavigationResourcePool`.
- **Componentes React / R3F (`components/`)**: `NavigationLayer`, `ZoneOverlays`, `PathAndLosOverlay`, `DoorAndObstacleOverlay`, `ConfirmedEntityMover`, `NavigationFeedbackOverlay`.

## Dependências

- Runtime: `react`, `three`, `@react-three/fiber`, `@react-three/drei`.
- Tipos de domínio/view: `packages/engine/navigation/types.ts`, `packages/engine/navigation/errors.ts`, `packages/engine/view/types.ts`, `packages/engine/board/types.ts`.
- Nenhuma dependência npm adicional foi introduzida.

## Exemplo de Uso

```tsx
import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import {
  ConfirmedEntityMover,
  createNavigationIntentController,
  NavigationFeedbackOverlay,
  NavigationLayer,
  type ZoneId,
} from "./visual/navigation";

// Dentro da cena integrada:
function NavigationScene({
  boardView,
  zoneBounds,
  pathPreview,
  lineOfSight,
  socketEmitter,
  explainCommandRejection,
}) {
  const [hoveredZoneId, setHoveredZoneId] = useState<ZoneId | null>(null);

  const intentController = useMemo(
    () =>
      createNavigationIntentController({
        emitter: socketEmitter,
        explainRejection: explainCommandRejection,
      }),
    [socketEmitter, explainCommandRejection],
  );

  return (
    <>
      <Canvas frameloop="demand">
        <NavigationLayer
          boardView={boardView}
          zoneBounds={zoneBounds}
          hoveredZoneId={hoveredZoneId}
          pathPreview={pathPreview}
          lineOfSight={lineOfSight}
          onHoverZone={setHoveredZoneId}
          onRequestMove={(targetZoneId) =>
            intentController.requestMove("hero-1", targetZoneId, "player-1")
          }
          onRequestOpenDoor={(doorId) =>
            intentController.requestOpenDoor("hero-1", doorId, "player-1")
          }
        />
        <ConfirmedEntityMover
          entityId="hero-1"
          confirmedZoneId="z-street"
          confirmedRevision={1}
          zoneBounds={zoneBounds}
        >
          {/* Miniatura do sobrevivente apoiada em Y = 0 */}
        </ConfirmedEntityMover>
      </Canvas>
      <NavigationFeedbackOverlay
        rejection={intentController.getLastRejection()}
        onDismissRejection={() => intentController.clearLastRejection()}
      />
    </>
  );
}
```

## Eventos Consumidos e Produzidos

- **Consumidos**:
  - `BoardViewModel` (zonas, seleção, destinos acessíveis, aglomeração `crowdBadge`, portas `DoorBadgeView`).
  - `PathResult` e `LineOfSightResult` (projeção de caminho, custo total e bloqueios de linha de visão).
  - Confirmações e recusas do servidor (`acknowledgeCommand`, `handleRejection` com código de erro da engine).
  - Mudanças confirmadas de `confirmedZoneId` / `confirmedRevision` para interpolação em `ConfirmedEntityMover`.
- **Produzidos**:
  - `MoveNavigationIntent` (`{ kind: 'move', commandId, entityId, targetZoneId, playerId, issuedAt }`).
  - `OpenDoorNavigationIntent` (`{ kind: 'open_door', commandId, entityId, doorId, playerId, issuedAt }`).
  - Callbacks de UI local (não autoritativos): `onHoverZone`, `onSelectZone`.

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/navigation/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações e Integração Pendente

- Este módulo não altera `apps/web/src/main.tsx`, `apps/web/src/Board.tsx` nem `apps/web/src/useRoom.ts` (arquivos compartilhados reservados para a etapa de integração final dos módulos visuais).
- A ligação do `NavigationIntentEmitter` ao transporte Socket.IO real (`useRoom.ts`) e a montagem dentro do `<Canvas>` compartilhado com `visual/board`, `visual/camera` e `visual/survivors` ficam pendentes para o merge final.
- `NavigationResourcePool.getPatternTexture` utiliza `document.createElement('canvas')` no navegador; em ambientes headless sem DOM retorna `null` de forma segura.
