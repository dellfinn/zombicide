# Visual Module — Enemy Miniatures & Horde Visuals (`apps/web/src/visual/enemies`)

Módulo 3D em React Three Fiber responsável pelas miniaturas de inimigos, diferenciação visual por arquétipo, distribuição espacial sem sobreposição em zonas aglomeradas (`C02`, `C09`, `C10`) e animações puramente visuais guiadas por eventos confirmados pelo servidor (`C08`, `C09`).

## Responsabilidade

- Renderizar miniaturas 3D com silhuetas, escalas, raios de base e cores de anel distintas por arquétipo (`walker`, `runner`, `fatty`, `necromancer`, `abomination` e fallback `generic`), compatíveis com `EnemyState` e `EnemyDefinition` de `packages/engine/enemies/`.
- Suportar `modelUrl` (GLB/GLTF via `useGLTF`) com fallback procedural automático (ErrorBoundary + Suspense) reutilizando cache compartilhado de geometrias/materiais (`createEnemyAssetCache` / `disposeEnemyAssetCache`) sem estado global mutável.
- Distribuir inimigos dentro de `ZoneWorldBounds` respeitando `occupiedSlots` (sobreviventes) e `reservedAreas`, apoiando todas as bases exatamente em `Y = 0` e exibindo badge de contagem agrupada por tipo quando a zona estiver lotada.
- Reproduzir estados visuais (`idle`, `targeted`, `damaged`, `eliminated`, `moving`, `attacking`) compatíveis com `frameloop="demand"` (`invalidate()` somente enquanto houver transição ou pulso de alvo ativo).
- **Não implementa** IA de horda nem regras de combate/dano; apenas reflete o estado confirmado pelo servidor e emite intenções tipadas de seleção/hover.

## Contratos Públicos (`index.ts`)

| Export                                                                                    | Tipo           | Descrição                                                                                                                               |
| ----------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `EnemyMiniature`                                                                          | Componente R3F | Miniatura individual com base em `Y = 0`, silhueta por arquétipo, suporte a `modelUrl` GLB e estados visuais.                           |
| `EnemyHordeGroup`                                                                         | Componente R3F | Renderiza toda a horda por zona usando `computeEnemySlotOffsets`, cache compartilhado com `dispose()` e badge de aglomeração.           |
| `computeEnemySlotOffsets`                                                                 | Função pura    | Calcula posições determinísticas `[x, 0, z]` sem colisão entre bases nem sobreposição com sobreviventes, respeitando `ZoneWorldBounds`. |
| `summarizeEnemyCrowd`                                                                     | Função pura    | Agrupa e contabiliza inimigos por `typeId`/arquétipo e gera o texto compacto do badge de aglomeração.                                   |
| `ENEMY_ARCHETYPE_SPECS`, `resolveEnemyArchetype`, `getEnemyVisualSpec`                    | Specs/Helpers  | Resolução de arquétipos (PT/EN + fallback `generic`) e paleta/dimensões medievais.                                                      |
| `sampleEnemyAnimation`                                                                    | Função pura    | Amostrador de transformação visual para `idle`, `targeted`, `damaged`, `eliminated`, `moving`, `attacking`.                             |
| `createEnemyAssetCache`, `disposeEnemyAssetCache`                                         | Cache WebGL    | Cache isolado de geometrias e materiais compartilhados com limpeza explícita.                                                           |
| `quarterTurnToRadians`, `DEFAULT_TILE_SIZE`, `DEFAULT_TILE_THICKNESS`, `MINIATURE_BASE_Y` | Contrato 3D    | Constantes e conversão de rotação compatíveis com os demais módulos visuais.                                                            |

### Contrato Compartilhado 3D

- Plano horizontal `XZ`, altura `+Y`.
- Superfície das peças em `Y = 0` (`DEFAULT_TILE_THICKNESS = 0.16`, `DEFAULT_TILE_SIZE = 5`).
- Base das miniaturas apoiada exatamente em `Y = 0` (`MINIATURE_BASE_Y = 0`).
- Anel de alvo em combate posicionado em `Y = 0.04` (dentro da camada de overlays `Y ∈ [0.02, 0.06]`).
- `QuarterTurn = 0 | 90 | 180 | 270` → `rotation.y = -(rotation * Math.PI) / 180`.

## Dependências

- `react` 19, `three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7 (já presentes em `apps/web/package.json`).
- Tipos estruturalmente compatíveis com `packages/engine/enemies/types.ts` (`EnemyState`, `EnemyDefinition`) e `packages/engine/view/types.ts` (`ZoneViewModel`).

## Exemplo de Uso

```tsx
import { Canvas } from "@react-three/fiber";
import {
  EnemyHordeGroup,
  SAMPLE_ENEMY_DEFINITIONS,
  SAMPLE_SURVIVOR_SLOTS,
  SAMPLE_ZONE_BOUNDS,
  createFixtureHorde,
} from "./visual/enemies";

export function HordePreview() {
  const enemies = createFixtureHorde("zone-center", 12);

  return (
    <Canvas frameloop="demand" shadows>
      <EnemyHordeGroup
        enemies={enemies}
        zoneBoundsById={SAMPLE_ZONE_BOUNDS}
        definitions={SAMPLE_ENEMY_DEFINITIONS}
        occupiedSlotsByZone={SAMPLE_SURVIVOR_SLOTS}
        targetedEnemyIds={["enemy-zone-center-01"]}
        onSelectEnemy={(intent) => {
          console.log("Intenção de alvo:", intent);
        }}
      />
    </Canvas>
  );
}
```

## Eventos Consumidos e Produzidos

- **Consumidos (via props derivadas do servidor)**:
  - Lista de `EnemyVisualInstance` (`id`, `typeId`, `zoneId`, `health`, `visualState`, `transition`, `isTargeted`).
  - `zoneBoundsById: Record<string, ZoneWorldBounds>` fornecido pelo módulo de tabuleiro.
  - `occupiedSlotsByZone` / `reservedAreasByZone` fornecidos pelo módulo de sobreviventes/navegação.
- **Produzidos (intenções tipadas)**:
  - `onSelectEnemy(intent: EnemySelectIntent)` → `{ kind: 'select_enemy', enemyId, zoneId, typeId }`
  - `onHoverEnemy(intent: EnemyHoverIntent | null)` → `{ kind: 'hover_enemy', enemyId, zoneId, typeId } | null`

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/enemies/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações e Integração Pendente

- **Assets GLB**: não há arquivos `.glb` de inimigos em `references/zombies/` no momento; o módulo utiliza silhuetas procedurais medievais otimizadas e aceita `modelUrl` assim que os modelos 3D forem disponibilizados.
- **Integração com a cena principal**: aguarda o merge das branches visuais (`visual-board`, `visual-survivors`, `visual-camera`, `visual-enemies`) para conectar `EnemyHordeGroup` ao `<Canvas>` compartilhado recebendo `ZoneWorldBounds` reais do tabuleiro e `occupiedSlotsByZone` dos sobreviventes.

### Zumbis Vinish.Dev

`/preview-zombies.html?tipo=walker`, `runner` e `fatty` são prévias locais com a mesma câmera e posição na mesa real.
As miniaturas usam os GLBs originais Zombie Woman, Zombie Runner e Bloated Zombie, sob CC BY 4.0 (veja `public/models/enemies/ATTRIBUTION.md`). Só alinhamento, tamanho e reprodução dos clipes mudam. Após uma mudança de zona decidida pelo motor, o Lerdo usa Walk a 0,8×, o Corredor usa Run a 1,2× e o Balofo usa Walk a 0,58×. O visual em repouso congela uma pose do clipe Idle para não manter o render ativo em hordas paradas. Não há alteração de dano, turno, quantidade de ações nem de deslocamento válido.

Os modelos só carregam ao aparecer; uma miniatura procedural cobre a espera e falhas do GLB. Para hordas grandes, o limite de 12 miniaturas detalhadas conserva o custo de renderização; as demais continuam usando as esculturas procedurais. As malhas originais não foram reduzidas nem redesenhadas.

### Prévia visual do Necromante

Com `npm run dev -w @vigilia/web`, abra `/preview-necromancer.html` para ver em mesa a miniatura e seu marcador violeta, separados.
O [Lich Undead Sorcerer da Mint](https://mint.gg/free-3d-models/lich-undead-sorcerer) é um GLB estático, CC0. Seus materiais e texturas são originais; a cena ajusta a escala e a orientação. Se o GLB não carregar, a escultura procedural é exibida.

O marcador é exibido para cada zona ativa presente em `necromancerSpawnZones`, independentemente da posição da miniatura. A prévia injeta essas zonas em um cenário de teste, mas esta alteração não implementa as regras de invasão e fuga do Necromante.
