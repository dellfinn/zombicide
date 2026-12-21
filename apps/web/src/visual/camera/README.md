# Visual Camera (`apps/web/src/visual/camera`)

Sistema independente de controle de câmera ortográfica tática para tabuleiros 3D em Three.js / React Three Fiber (`C02`, `C14`).

## Responsabilidade

- Controlar a câmera ortográfica com perspectiva superior inclinada sobre o plano `XZ` (`+Y` para cima), garantindo que o ângulo polar nunca inverta a visão nem atravesse a superfície do tabuleiro (`Y = 0`).
- Prover pan (mouse e toque de 1 dedo), zoom (scroll do mouse e pinça de 2 dedos) e rotação controlada (arraste com botão direito/meio, `Shift + arraste` ou atalhos de teclado/passos discretos), sempre respeitando limites proporcionais a `BoardBounds`.
- Adaptar enquadramento automaticamente ao tamanho do tabuleiro (`1×2`, `2×2`, `3×3`, etc.) e ao redimensionamento de viewport (desktop e mobile) via `fitBoard` e `resetCamera`.
- Executar transições suaves para `focusEntity` e `focusZone` com suporte nativo a `frameloop="demand"` (chamando `invalidate()` apenas enquanto a transição ou interação estiver ativa).
- Separar estritamente clique e arraste (`wasDragGesture` / `shouldSuppressClick`) para impedir seleção acidental de zonas ou miniaturas após movimentar a câmera.
- Isolar eventos originados sobre elementos HTML de HUD/overlay (`shouldIgnoreDomEvent`, `isTypingElement`, `data-camera-ignore="true"`).
- Não implementa regras de jogo nem movimentação de personagens.

## Contrato Compartilhado 3D

| Parâmetro               | Valor / Regra                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Plano do tabuleiro      | `XZ` horizontal, altura em `+Y`, origem `(0, 0, 0)` no centro do tabuleiro                                                      |
| Peças do tabuleiro      | Topo em `Y = 0`, espessura em `Y ∈ [-0.16, 0]` (`DEFAULT_TILE_THICKNESS = 0.16`)                                                |
| Escala padrão           | `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada                                                                     |
| Overlays de navegação   | `Y ∈ [0.02, 0.06]` (`OVERLAY_Y_MIN`, `OVERLAY_Y_MAX`)                                                                           |
| Base das miniaturas     | Apoiada em `Y = 0`                                                                                                              |
| Rotação (`QuarterTurn`) | `0 \| 90 \| 180 \| 270` horário olhando de `+Y` para baixo; `rotation.y = -(rotation * Math.PI) / 180` (`quarterTurnToRadians`) |

## Contratos Públicos (`index.ts`)

### Componentes, Contexto e Comandos Obrigatórios

- `CameraProvider`: provedor de contexto sem estado global mutável que conecta controles HTML externos ao `<Canvas>` com a instância ativa do `CameraController`.
- `CameraController`: componente React Three Fiber montado dentro de `<Canvas frameloop="demand" orthographic>`.
- `useBoardCamera()`: hook utilizável tanto dentro do `<Canvas>` quanto em componentes HUD externos.
- `focusEntity(controller, position, options?)`: foca suavemente uma posição `[x, y, z]` respeitando `BoardBounds` e limites de zoom.
- `focusZone(controller, bounds, options?)`: enquadra uma `ZoneWorldBounds` (retangular ou com `polygon`).
- `resetCamera(controller, options?)`: restaura centro do tabuleiro, zoom ajustado e ângulos padrão.
- `fitBoard(controller, bounds?, options?)`: recalcula e enquadra o tabuleiro inteiro no viewport atual.
- `CameraTestScene`: cena independente com geometrias simples e HUD encapsulado para validação visual e manual.

### Tipos de Fronteira

- `WorldVec3 = readonly [number, number, number]`
- `QuarterTurn = 0 | 90 | 180 | 270`
- `BoardBounds = { readonly width: number; readonly depth: number; readonly center: WorldVec3 }`
- `ZoneWorldBounds = { readonly zoneId: string; readonly tileId: string; readonly center: WorldVec3; readonly width: number; readonly depth: number; readonly polygon?: readonly WorldVec3[] }`
- `CameraPose`, `CameraLimits`, `CameraConfig`, `BoardCameraHandle`, `UseBoardCameraResult`

### Helpers Puros

- Matemática e enquadramento (`math.ts`): `createBoardBoundsFromGrid`, `computeFitBoardPose`, `computeResetCameraPose`, `computeFocusEntityPose`, `computeFocusZonePose`, `computeCameraLimits`, `clampCameraPose`, `interpolateCameraPose`, `sphericalToCartesian`, `screenDeltaToWorldPan`, `quarterTurnToRadians`.
- Gestos e isolamento (`gestures.ts`): `createDragGestureTracker`, `computePinchState`, `shouldIgnoreDomEvent`, `isTypingElement`.

## Dependências

- `react` 19
- `three` 0.180
- `@react-three/fiber` 9.4
- Nenhuma dependência externa adicional foi instalada.

## Exemplo de Uso

```tsx
import { Canvas } from "@react-three/fiber";
import {
  CameraController,
  CameraProvider,
  createBoardBoundsFromGrid,
  focusZone,
  useBoardCamera,
  type ZoneWorldBounds,
} from "./visual/camera";

const boardBounds = createBoardBoundsFromGrid(3, 3);

function BoardHud({ firstZone }: { firstZone: ZoneWorldBounds }) {
  const camera = useBoardCamera();
  return (
    <div data-camera-ignore="true">
      <button onClick={() => camera.fitBoard()}>Enquadrar</button>
      <button onClick={() => camera.resetCamera()}>Resetar</button>
      <button onClick={() => camera.rotateStep("cw")}>Girar +45°</button>
      <button onClick={() => camera.handle && focusZone(camera.handle, firstZone)}>
        Focar Zona
      </button>
    </div>
  );
}

function SelectableZone({
  zone,
  onSelect,
}: {
  zone: ZoneWorldBounds;
  onSelect: (id: string) => void;
}) {
  const camera = useBoardCamera();
  return (
    <mesh
      position={[zone.center[0], 0.03, zone.center[2]]}
      rotation-x={-Math.PI / 2}
      onClick={(event) => {
        event.stopPropagation();
        if (camera.wasDragGesture()) return;
        onSelect(zone.zoneId);
      }}
    >
      <planeGeometry args={[zone.width, zone.depth]} />
      <meshBasicMaterial transparent opacity={0.15} depthWrite={false} />
    </mesh>
  );
}

export function GameTable({ firstZone }: { firstZone: ZoneWorldBounds }) {
  return (
    <CameraProvider>
      <BoardHud firstZone={firstZone} />
      <Canvas frameloop="demand" orthographic dpr={[1, 1.5]} camera={{ near: 0.1, far: 200 }}>
        <CameraController boardBounds={boardBounds} />
        <SelectableZone zone={firstZone} onSelect={() => {}} />
      </Canvas>
    </CameraProvider>
  );
}
```

## Eventos Consumidos e Produzidos

### Consumidos (apenas quando originados no `<canvas>` WebGL)

- `pointerdown`, `pointermove`, `pointerup`, `pointercancel`: pan (1 dedo / botão esquerdo), rotação controlada (botão direito, meio ou `Shift + esquerdo`) e pinça de 2 dedos (zoom + pan simultâneos).
- `wheel` (`passive: false`): zoom proporcional com clamping.
- `contextmenu`: suprimido apenas sobre o `<canvas>` quando rotação está habilitada.
- `keydown` (ignorado em `input`, `textarea`, `select` e `contentEditable`): `Q`/`E` (rotação), `R` (reset), `C` (fit/centralizar), `+`/`-` (zoom).

### Produzidos

- `onPoseChange(pose: CameraPose)`: disparado sempre que a pose efetiva da câmera muda (interação, transição ou resize).
- `onDragStateChange(isDragging: boolean)`: notifica início e fim de arraste ativo.
- Atualização reativa no `CameraProvider` (`pose`, `dragging`, `animating`, `isReady`) e invalidação sob demanda (`invalidate()`).

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/camera/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações

- Projetado exclusivamente para `<Canvas orthographic>`; se montado com câmera perspectiva, posicionamento e `lookAt` funcionam, mas o enquadramento por `zoom` ortográfico não se aplica.
- A cena `CameraTestScene.tsx` é independente e ainda não está montada em `apps/web/src/main.tsx` devido ao isolamento de arquivos entre agentes paralelos.

## Integração Pendente

- Conectar `CameraProvider` e `CameraController` na cena unificada de mesa 3D junto aos módulos `visual/board`, `visual/survivors` e `visual/navigation`, passando `BoardBounds` calculado a partir do tabuleiro montado (`assembleBoardGraph`).
- Chamar `camera.wasDragGesture()` / `camera.shouldSuppressClick()` nos handlers `onClick` de zonas (`visual/navigation`) e miniaturas (`visual/survivors`) para garantir conformidade com `C02`.
