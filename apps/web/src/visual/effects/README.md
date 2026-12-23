# Módulo Visual · Marcadores de Mesa e Dados (`apps/web/src/visual/effects/`)

## Responsabilidade

Implementa os marcadores 3D apoiados sobre o tabuleiro e a bandeja visual de dados de combate (HUD), sempre subordinados ao estado e aos resultados confirmados pelo servidor:

- **`DoorMarker3D`**: portas posicionadas na fronteira entre duas zonas (`open`, `closed`, `locked`), com diferenciação visual + simbólica, animação suave de folhas compatível com `frameloop="demand"` e emissão de intenção tipada (`OpenDoorIntent`) ao clicar em portas fechadas.
- **`ObjectiveBeacon3D`**: objetivos coletáveis (`red`, `blue`, `green`, `q2-black-book`), zona de saída (`variant="exit"`), faróis (`lit`, `unlit`, `completed` em `C11`/`C13`) e carroça (`variant="cart"`). Direção visual e referências oficiais documentadas em `references/objectives/README.md` (alinhadas ao círculo rúnico de `PortalAura`/`SpawnZoneMarker3D`; fidelidade ≥ 90% nos selos SVG).
- **`NoiseToken3D`**: token metálico de ruído apoiado em `Y = 0.03` com contador e escala visual por intensidade.
- **`SpawnZoneMarker3D`**: selo rúnico de zona de invasão (`active` / `inactive`, variantes `standard`, `necromancer`, `breach`) apoiado em `Y = 0.03`.
- **`DiceTrayOverlay`**: bandeja visual unificada de dados com animação 3D (`Dice3DCanvas` usando `pecas/dado.glb`), bandeja 2D sincronizada, moldura medieval (`OrnateFrame`) e fita inferior opcional de resumo de combate (`combatSummary` com dano, armadura, eliminações e XP). Recebe `rolls`, `threshold` e `hits` exatos do servidor, executa giro cosmético determinístico (**zero `Math.random()`**) e destaca acertos/erros preservando exatamente a ordem e os valores recebidos.

## Contrato Compartilhado 3D

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Escala**: `DEFAULT_TILE_SIZE = 5`, `DEFAULT_TILE_THICKNESS = 0.16`, origem `(0, 0, 0)` no centro do tabuleiro.
- **Camadas Y**:
  - Superfície do tabuleiro: `TABLETOP_SURFACE_Y = 0` (`DoorMarker3D` e `ObjectiveBeacon3D` apoiados em `Y = 0`).
  - Overlays de navegação: `Y ∈ [0.02, 0.06]`.
  - Tokens planos (`NoiseToken3D`, `SpawnZoneMarker3D`): base em `FLAT_TOKEN_BASE_Y = 0.03` com `polygonOffset` e altura `0.07` para evitar z-fighting.

## Contratos Públicos (`index.ts`)

- **Componentes**: `DoorMarker3D`, `ObjectiveBeacon3D`, `NoiseToken3D`, `SpawnZoneMarker3D`, `DiceTrayOverlay`, `Scenery`, `RoomShadows`.
- **Arquitetura normalizada de peças (`tileArchitecture.ts`)**:
  - `TILE_ARCHITECTURE` e `TILE_ZONE_REGIONS_BY_FACE`: fonte única derivada deterministicamente de `TILE_DEFINITIONS` + `TILE_SPLIT_BY_FACE` em coordenadas normalizadas `[0..1]` (`u` → `+X`, `v` → `+Z`) para todas as **18 faces oficiais** (`1R`–`9V`). Garante por construção que nenhuma parede bloqueia conexões `open` (intra-peça ou inter-peça), toda conexão `wall` tem parede sólida, toda conexão `door` tem vão aberto + porta centralizada, e `zoneRegions` (injetadas via `zoneRegionsByFace` em `buildBoardZonesWorldBounds`) delimitam exatamente os quadrados de seleção (`ZoneOverlays`), sombras (`RoomShadows`) e áreas livres de spawn (`SpawnZoneMarker3D`).
  - `deriveTileArchitectureFromDefinition(def, split, props?)`, `buildZoneRegionsFromSplit(split)`, `collectBoardWallsWorld(tiles, tileSize?)`, `resolveWallSegmentWorld(...)`, `segmentsIntersectXZ(...)`, `segmentCrossesRectInteriorXZ(...)`, `pointToSegmentDistanceXZ(...)`.
  - `parseTileDoorId(doorId)`, `resolveWallSegmentLocal(wall, tileSize)`, `resolvePropPlacementLocal(prop, tileSize)`, `resolveDoorAnchorWorld(tile, anchor, grid, tileSize?)`, `resolveBoardDoorPlacement(doorId, tiles, tileSize?)`.
- **Funções puras**:
  - `computeEdgeMidpoint(fromZone, toZone, elevationY?)`
  - `computeMarkerOffset(zone, slot?, options?)`
  - `classifyDiceRolls(rolls, threshold, expectedHits?, effectiveRolls?, sides?)`
  - `formatDiceTraySummary(classification, combatSummary?, isRolling?)`
  - `getDeterministicSpinFace(dieIndex, step, finalValue, sides?)`
  - `getDoorVisualState(state)`
  - `getBeaconVisualState(status, variant?)`
  - `mapMissionObjectiveMarkers(objective, activeBeaconZones, options?)`
  - `getNoiseTokenVisualState(count)`
  - `getSpawnZoneVisualState(active, variant?)`
- **Gestão WebGL**: `createEffectsResourcePool`, `disposeEffectsResourcePool`, `EffectsResourceContext`, `useEffectsResourcePool`, `getOrCreateStandardMaterial`.
- **Fixtures**: `SAMPLE_ZONE_BOUNDS`, `SAMPLE_DOORS`, `SAMPLE_BEACONS`, `SAMPLE_NOISE_BY_ZONE`, `SAMPLE_SPAWNS`, `SAMPLE_MISSION_OBJECTIVE`, `SAMPLE_DICE_ROLL`.

## Dependências

- React 19, Three.js (`three`), `@react-three/fiber`, `@react-three/drei`.
- Apenas `import type` dos contratos de `packages/engine/{navigation,missions,view,random}/`.
- Nenhuma nova dependência adicionada.

## Exemplo de Uso

```tsx
import { useEffect, useMemo } from "react";
import {
  createEffectsResourcePool,
  disposeEffectsResourcePool,
  DiceTrayOverlay,
  DoorMarker3D,
  EffectsResourceContext,
  NoiseToken3D,
  ObjectiveBeacon3D,
  SpawnZoneMarker3D,
  SAMPLE_DICE_ROLL,
  SAMPLE_ZONE_BOUNDS,
} from "./visual/effects";

export function TabletopEffectsLayer() {
  const pool = useMemo(() => createEffectsResourcePool(), []);
  useEffect(() => () => disposeEffectsResourcePool(pool), [pool]);

  return (
    <EffectsResourceContext.Provider value={pool}>
      <DoorMarker3D
        doorId="door-1"
        state="closed"
        fromZone={SAMPLE_ZONE_BOUNDS["z-nw"]}
        toZone={SAMPLE_ZONE_BOUNDS["z-n"]}
        onOpenDoorIntent={(intent) => console.log("Enviar intenção ao servidor:", intent)}
      />
      <ObjectiveBeacon3D id="beacon-central" zone={SAMPLE_ZONE_BOUNDS["z-n"]} status="lit" />
      <NoiseToken3D zone={SAMPLE_ZONE_BOUNDS["z-s"]} count={3} />
      <SpawnZoneMarker3D zone={SAMPLE_ZONE_BOUNDS["z-nw"]} active />
    </EffectsResourceContext.Provider>
  );
}

export function CombatDiceHud() {
  return <DiceTrayOverlay {...SAMPLE_DICE_ROLL} />;
}
```

## Eventos Consumidos e Produzidos

- **Consumidos**:
  - `ZoneWorldBounds` (fornecidos pelo módulo de tabuleiro/navegação).
  - `DoorState` / `DoorBadgeView`, `MissionObjective`, `activeBeaconZones`, `cartZoneId`, contagem de ruído e estado de zonas de invasão vindos das projeções do servidor/motor.
  - `rolls`, `threshold`, `hits` (e opcionalmente `effectiveRolls`) de `ATTACK_RESOLVED` / `DiceRollResult`.
- **Produzidos**:
  - `OpenDoorIntent` (`{ type: 'OPEN_DOOR_INTENT', doorId, zones, currentState }`) via `onOpenDoorIntent`.
  - Callbacks de seleção (`onSelect`) em `ObjectiveBeacon3D`, `NoiseToken3D` e `SpawnZoneMarker3D`.
  - `onClose` e `onAnimationComplete(classification)` em `DiceTrayOverlay`.

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/effects/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações e Integração Pendente

- Este módulo não edita `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx` ou `apps/web/src/main.tsx`; a montagem final dentro do `<Canvas>` compartilhado e a conexão com o socket (`useRoom.ts`) ocorrerão na etapa de integração dos módulos visuais.
- Para compartilhar um único pool de geometrias e materiais WebGL entre todos os marcadores da cena (recomendado em tabuleiros densos), envolva os marcadores com `<EffectsResourceContext.Provider value={pool}>` e chame `disposeEffectsResourcePool(pool)` ao desmontar.
- Sem provider explícito, cada marcador cria e descarta seu próprio pool local automaticamente ao desmontar.

## Ambientação da mesa 3D

- `Atmosphere` desenha madeira e névoa exterior com oito amostras por raio, uma camada de neblina na borda e poeira. O relógio ambiental solicita até 24 quadros por segundo, independentemente das animações das miniaturas. Com movimento reduzido, névoa e brasas ficam estáticas, o XP aparece fixo e o rastro e os flashes ficam desativados.
- `PortalAura` / `SpawnZoneMarker3D`: renderizam o selo rúnico de caveira com anéis concêntricos, runas e 4 pontas cardeais (`/assets/effects/spawn-rune-seal.webp`) assentado sobre o piso (`polygonOffset`, `AdditiveBlending` quando ativo e runa apagada quando inativo), acompanhado de luz quente sutil, duas camadas de fumaça volumétrica FBM em `Billboard` e 48 brasas determinísticas em espiral (`spawnSealConfig.ts`), tudo escalável via `tileSize`. `boardEvents` lê somente resultados confirmados. Uma onda ilumina as zonas que efetivamente receberam zumbis, na ordem do resultado e sem repetição. O arco é um efeito visual entre essas zonas. O XP aparece na última posição do alvo ou no centro da zona para um inimigo agrupado. Retomar a partida não repete efeitos antigos.
- `Scenery` consome `TILE_ARCHITECTURE` (coordenadas normalizadas `[0..1]` para todas as 18 faces `1R`–`9V`) e aceita `tileSize` opcional (`DEFAULT_TILE_SIZE` por padrão), escalando comprimento, altura e espessura das paredes bem como posição e escala dos adereços proporcionalmente a `tileSize / DEFAULT_TILE_SIZE` antes da rotação da peça. Paredes baixas, móveis e escombros são visuais e não alteram o grafo ou as texturas.
- `DoorMarker3D` aceita `placementOverride` (calculado via `resolveBoardDoorPlacement`) e `tileSize`, mantendo escala e alinhamento aos vãos de parede invariantes a resize e rotação em todas as 11 missões (`0..10`).
- `RoomShadows` aceita `tileSize` opcional e dimensiona as máscaras de interiores fechados (`darkInteriorZones`) dinamicamente conforme `tile.size ?? tile.dimension ?? grid.tileSize`. Cada máscara usa a zona interior da grade 3×3. A luz se propaga por passagens abertas sem atravessar portas fechadas, sendo ativada apenas por `revealedZones`, portas abertas ou sobreviventes no interior (inimigos pré-posicionados em prédios fechados não dissipam a penumbra). A abertura aceita pelo motor retira a penumbra mesmo quando não há inimigos. O motor solo informa as zonas reveladas e as cartas de invasão compradas ao abrir uma construção.
- `OutskirtsRing` / `outskirtsLayout.ts` / `outskirtsCollision.ts`: geram o anel determinístico de construções, muros, escombros, árvores, cercas, tochas e braseiros usando os footprints reais em XZ dos `.glb` (`OUTSKIRTS_MODEL_FOOTPRINTS`) e resolvem colisões OBB-vs-OBB e OBB-vs-tabuleiro via SAT 2D (`resolveOutskirtsOverlaps`, folga mínima `OUTSKIRTS_MIN_ITEM_GAP = 0.35u`). Em desenvolvimento (`import.meta.env.DEV`), `OutskirtsRing` dispara `console.error("[outskirts] ...")` se qualquer sobreposição ocorrer. A validação contínua contra os `.glb` reais roda em `npm run validate:outskirts` (incluído em `npm run check`, `npm run build`, `npm test`, `tests/outskirts-overlaps.spec.ts` e `.githooks/pre-commit`) e suporta modo contínuo (`npm run validate:outskirts:watch` ou `--interval <segundos>`).

## Sistema AAA de VFX de Combate, Magia e Zumbis (WebGPU / TSL)

- **Catálogo unificado (`vfxCatalog.ts`)**: 37 receitas tipadas com curvas explícitas em 3 fases (**Antecipação → Impacto → Dissipação**), direção de ataque, intensidade de luz dinâmica e camera shake proporcional (limitado para preservar jogabilidade):
  - **Corpo a corpo**: `melee_sword_slash`, `melee_dagger_flurry`, `melee_axe_cleave`, `melee_greatsword_arc`, `melee_hammer_crush`, `melee_improvised_strike`, `melee_critical_cleave`, `melee_miss_whiff`.
  - **Longo alcance**: `ranged_arrow_shot`, `ranged_bolt_shot`, `ranged_repeating_volley` (3 virotes escalonados), `ranged_heavy_bolt`, `ranged_ricochet_armor`.
  - **Magia de ataque**: `magic_mana_blast`, `magic_fireball`, `magic_fire_bolt`, `magic_lightning_bolt` (arco voltaico volumétrico em X-ribbon), `magic_death_strike`, `magic_inferno`.
  - **Encantamentos oficiais**: `enchant_healing`, `enchant_invisibility`, `enchant_repulse`, `enchant_speed`.
  - **Bile & Fogo de Dragão**: `dragon_bile_splash`, `dragon_fire_inferno`.
  - **Defesa, Feedback e Ambiente**: `defense_shield_block`, `survivor_wound`, `level_up_burst`, `necromancer_summon`, `door_breach`.
  - **Mortes específicas por dano e classe**: `death_slash`, `death_blunt`, `death_pierce`, `death_fire`, `death_magic`, `death_abomination`, `death_necromancer`.
  - **Perfis de impacto por classe de zumbi (`ZOMBIE_IMPACT_PROFILES`)**: modulam volume/cor/velocidade de sangue, energia sobrenatural e shake para `walker`, `runner`, `fatty`, `abomination` e `necromancer`.
- **Pooling GPU sem alocações por ataque (`vfxParticlePool.ts` + `vfxShaders.ts` + `VfxSignatureMesh.tsx`)**: `EventEffectsLayer` monta uma única instância de `VfxParticlePool` (4 canais `InstancedMesh` com `SpriteNodeMaterial` TSL: `spark_add`, `blood_norm`, `smoke_norm`, `arcane_add`), respeitando os orçamentos de `graphicsQuality` (`low`/`medium`/`high`), `reducedMotion`, colisão de piso `Y >= 0.04` e desativação automática.
- **Integração com mecânicas reais (`boardEvents.ts` + `useBoardEffects.ts` + `useGameTableActions.ts`)**: `resolveCommandVfxEvents` e `showCommandEffects` consomem resultados confirmados de `attack`, `cast_enchantment`, `throw_dragon_bile`, `ignite_dragon_fire`, `open_door` e `end_turn` (`enemyAttacks`, saves de armadura, ferimentos e evolução de nível de perigo).
- **Galeria VFX no Debug Studio 3D (`/debug/studio?aba=vfx`, `VfxGalleryView.tsx`)**: palco WebGPU dedicado com seletor de categoria, classe de zumbi alvo, slow-motion (`0.25x`/`0.5x`/`1x`), qualidade (`low`/`medium`/`high`), teste de stress (`8×` simultâneos) e telemetria das 3 fases e do pool.
