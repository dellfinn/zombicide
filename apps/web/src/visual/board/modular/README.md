# Modular PBR Floor Renderer (`apps/web/src/visual/board/modular`)

Renderizador tridimensional modular em React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4) responsável por materializar o `BoardFloorPlan` em **3 camadas verticais**, com gerenciamento rigoroso de memória (`disposeAll()`), suporte a `frameloop="demand"` e fallback procedural offline.

## Contrato Vertical 3D

| Camada                        | Componente             | Cota Vertical (`Y`)                            | Responsabilidade                                                                                                 |
| ----------------------------- | ---------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Corpo físico das peças        | `ModularFloorRenderer` | `Y ∈ [-tileThickness, -0.002]`                 | Base escura das peças modulares (idêntica a `BoardTile`)                                                         |
| **Camada 1** — Superfície PBR | `ModularZoneMesh`      | `Y = 0` (`FLOOR_SURFACE_Y`)                    | Zonas PBR com simetria D4 (UVs pré-transformadas) e faixa suave de `seamless-blend`                              |
| **Camada 2** — Decalques      | `FloorDecalLayer`      | `Y = 0.004` (`FLOOR_DECAL_Y`)                  | Overlays alpha (`transparent`, `depthWrite: false`, `polygonOffset`) sem Z-fighting                              |
| **Camada 3** — Transições     | `EdgeTransitionLayer`  | `Y ∈ [0, 0.016]` (`<= FLOOR_TRANSITION_MAX_Y`) | Soleiras, degraus, pilastras, rodapés e frisos externos estritamente abaixo de `NAVIGATION_OVERLAY_MIN_Y = 0.02` |

## Arquivos do Módulo

- `contractTypes.ts` — Espelho estrutural do `BoardFloorPlan`, `FloorTextureManifest`, constantes de cota vertical e IDs reservados (12 variantes PBR + 6 decalques).
- `layoutMath.ts` — Funções puras testáveis em Node sem WebGL (`computeZoneWorldTransform`, `computeZoneUvTransform`, `applyZoneUvTransformToPoint`, `computeEdgeTransitionTransform`, `computeDecalWorldTransform`, `globalZoneCoordToWorldXZ`, `cardinalDirectionToYaw`).
- `pbrMaterialPool.ts` — Pool de texturas e materiais PBR sob demanda (`albedo` em `SRGBColorSpace`, `normal` e `roughness` em `NoColorSpace`, `RepeatWrapping`, anisotropia segura), fallback medieval sóbrio enquanto carrega ou offline, disparo de `invalidate()` e `disposeAll()` sem vazamentos.
- `ModularZoneMesh.tsx` — Camada 1: reutiliza geometrias unitárias compartilhadas por combinação D4 (preservando normais `+Y`) e aplica suavização de emenda em `seamless-blend`.
- `FloorDecalLayer.tsx` — Camada 2: renderiza `FloorDecalPlacement[]` em `Y = 0.004`.
- `EdgeTransitionLayer.tsx` — Camada 3: reutiliza `BoxGeometry` compartilhada para `door-threshold-step`, `interior-door-threshold`, `cutaway-wall-trim`, `interior-wall-trim`, `interior-arch`, `stairs-module` (3 degraus orientados por `direction`) e `outer-bevel-border`.
- `ModularFloorRenderer.tsx` — Componente orquestrador que monta o corpo físico das peças e as 3 camadas.
- `index.ts` — Barrel público do módulo.
- `tests/modular-renderer.test.ts` — Testes unitários em `node --test`.

## Exemplo de Uso

```tsx
import { Canvas } from "@react-three/fiber";
import { ModularFloorRenderer } from "./visual/board/modular";
import type { BoardFloorPlan, FloorTextureManifest } from "./visual/board/modular";
import type { BoardTileData } from "./visual/board/types";

export function ModularFloorPreview({
  plan,
  tiles,
  manifest,
}: {
  plan: BoardFloorPlan;
  tiles: readonly BoardTileData[];
  manifest?: FloorTextureManifest;
}) {
  return (
    <Canvas frameloop="demand" shadows camera={{ position: [0, 18, 12], fov: 40 }}>
      <ModularFloorRenderer plan={plan} tiles={tiles} manifest={manifest} receiveShadow />
    </Canvas>
  );
}
```

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/board/modular/tests/modular-renderer.test.ts
npm run build -w @vigilia/web
```

## Integração (Wave 2)

- `contractTypes.ts` mantém compatibilidade estrutural direta com `apps/web/src/visual/board/floor/types.ts` (Agente 02) e `apps/web/public/textures/floor/manifest.json` (Agente 01).
- Na Wave 2, `BoardRenderer` poderá alternar entre `'reference-scan'` e `'modular-pbr'` compondo `ModularFloorRenderer` sem alterar o contrato de `BoardBounds`, câmera ou overlays de navegação (`Y ∈ [0.02, 0.06]`).
