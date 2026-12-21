# Módulo Visual 3D — Survivor Miniatures (`apps/web/src/visual/survivors`)

Responsável pela renderização tridimensional, posicionamento anti-sobreposição, indicadores de estado e animações puramente visuais das miniaturas de sobreviventes em React Three Fiber (`three`, `@react-three/fiber`, `@react-three/drei`), atendendo aos cartões `C02` e `C03` (`docs/casos.md`).

## Responsabilidade

- Renderizar miniaturas 3D com bases circulares apoiadas exatamente em `Y = 0` (`MINIATURE_BASE_Y`), cores configuráveis por jogador, orientação (`QuarterTurn` ou radianos), escala e sombras (`castShadow` / `receiveShadow`).
- Priorizar carregamento de modelos `GLB`/`GLTF` quando `SurvivorModelSpec.modelUrl` for válido, com fallback automático para miniaturas procedurais medievais parametrizáveis e descarte completo (`dispose()`) de recursos WebGL no unmount.
- Separar estritamente a definição visual do modelo (`SurvivorModelSpec`) dos dados de estado vindos do domínio (`SurvivorVisualState`).
- Distribuir múltiplas miniaturas na mesma zona de forma determinística por `entityId`, sem sobreposição visual e com resumo de aglomeração (`ZoneCrowdSummary` + `ZoneCrowdBadge`) quando o limite visual é atingido (`C02`).
- Executar animações puramente visuais (deslocamento suave, ataque, interação, dano e derrotado) acionadas por props/eventos confirmados pelo domínio e compatíveis com `frameloop="demand"`.
- **Não** implementa regras de combate, habilidades ou mutação de estado do domínio.

## Contrato Compartilhado 3D

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Base das miniaturas**: apoiada exatamente em `Y = 0` (topo do tabuleiro em `Y = 0`; espessura das peças em `Y ∈ [-0.16, 0]`; overlays de navegação em `Y ∈ [0.02, 0.06]`).
- **Escala**: `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada.
- **Rotação**: `QuarterTurn = 0 | 90 | 180 | 270` graus horários olhando de `+Y` para baixo, convertido para `rotation.y = -(rotation * Math.PI) / 180` via `quarterTurnToRotationY` / `resolveFacingRadians`.

## Contratos Públicos (`index.ts`)

### Componentes

- `SurvivorMiniature` — miniatura individual com animação suave, indicadores e fallback GLB/procedural.
- `SurvivorGroup` — agrupa e distribui os sobreviventes de uma zona específica (`ZoneWorldBounds`), compartilhando um único `ProceduralResourcePool` e exibindo `ZoneCrowdBadge` quando aglomerada.
- `SurvivorsLayer` — camada de conveniência que agrupa sobreviventes em múltiplas zonas a partir de `zoneBoundsById`.
- `GltfSurvivorModel`, `ProceduralSurvivorMesh`, `SurvivorIndicators`, `ZoneCrowdBadge`.

### Utilitários Puros

- `computeZoneSlotOffsets(count, zoneBounds, baseRadius?, options?)` — calcula offsets determinísticos anti-sobreposição e `ZoneCrowdSummary`.
- `assignEntitiesToZoneSlots(entityIds, zoneBounds, baseRadius?, options?)` — ordena `entityIds` de forma estável e atribui slots sem saltos ao re-renderizar.
- `resolveSurvivorVisualFlags(state, model?)` — deriva indicadores visuais (`isDefeated`, `isWounded`, `isCritical`, `isExhausted`, `shortTag`, `statusHaloColor`, `facingRad`, `modelSource`).
- `computeAnimationSample(kind, progress)` — amostra pura da pose de animação para `move`, `attack`, `interact`, `damage` e `defeated`.
- `isValidModelUrl(url)` — valida URL/extensão `.glb`/`.gltf` antes do carregamento.
- `adaptCharacterSheetToVisualState(sheet, options)` — converte `CharacterSheetViewModel` (`packages/engine/view/types.ts`) em `SurvivorVisualState`.
- `createProceduralResourcePool(baseRadius?)` / `disposeObject3DResources(root)` — gerenciamento e limpeza de geometrias, materiais e texturas WebGL sem estado global mutável.

### Presets e Fixtures

- `SURVIVOR_MODEL_PRESETS` — paletas e arquétipos medievais inspirados nas referências reais em `references/characters/` (`clovis`, `ann`, `nelly`, `baldric`, `samson`, `ranger`).
- `SAMPLE_ZONE_BOUNDS`, `SAMPLE_SURVIVOR_ENTRIES`, `createCrowdedZoneFixture`.

## Dependências

Usa apenas dependências já presentes em `apps/web/package.json`:

- `react` 19
- `three` 0.180 (`three/examples/jsm/loaders/GLTFLoader.js`)
- `@react-three/fiber` 9.4
- `@react-three/drei` 10.7

## Exemplo de Uso

```tsx
import { Canvas } from "@react-three/fiber";
import { SAMPLE_SURVIVOR_ENTRIES, SAMPLE_ZONE_BOUNDS, SurvivorsLayer } from "./visual/survivors";

export function SurvivorsScene() {
  return (
    <Canvas frameloop="demand" shadows camera={{ position: [5, 14, 12], fov: 40 }}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[-8, 15, 6]} intensity={2} castShadow />
      <SurvivorsLayer
        survivors={SAMPLE_SURVIVOR_ENTRIES}
        zoneBoundsById={SAMPLE_ZONE_BOUNDS}
        onSelect={(entityId, zoneId) => {
          console.log("Selecionar sobrevivente:", entityId, zoneId);
        }}
        onInspectZoneCrowd={(zoneId, summary) => {
          console.log("Inspecionar aglomeração:", zoneId, summary.totalCount);
        }}
      />
    </Canvas>
  );
}
```

## Eventos Consumidos e Produzidos

- **Consumidos (props vindas do domínio / estado da mesa)**:
  - `SurvivorVisualState` (posição lógica `zoneId`, `health`, `maxHealth`, `actionsRemaining`, `isActiveTurn`, `isSelected`, `isDefeated`, `facing`, `activeAnimation`).
  - `ZoneWorldBounds` (fornecido pelo módulo de tabuleiro `visual/board`).
- **Produzidos (intenções tipadas, sem mutação de domínio)**:
  - `onSelect(entityId, zoneId)` — disparado apenas em cliques com `event.delta < 5` (preserva arraste de câmera).
  - `onHoverChange(entityId | null, zoneId | null)`
  - `onInspectZoneCrowd(zoneId, summary)` — clique no `ZoneCrowdBadge` em zonas aglomeradas.
  - `onModelStatusChange(entityId, status)` — `'procedural' | 'loading' | 'loaded' | 'fallback'`.

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/survivors/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações e Integração Pendente

- Atualmente não há arquivos `.glb`/`.gltf` versionados no repositório; todas as miniaturas usam o fallback procedural estilizado até que assets 3D externos sejam adicionados e referenciados em `SurvivorModelSpec.modelUrl`.
- A integração dentro do `<Canvas>` unificado da mesa (`apps/web/src/Board.tsx` / cena principal) será feita na fase de merge entre os módulos `visual/board`, `visual/camera`, `visual/survivors` e `visual/navigation`, ligando `ZoneWorldBounds` do tabuleiro e `CharacterSheetViewModel` do motor ao `SurvivorsLayer`.
- O pulso visual de turno ativo usa estado estático leve compatível com `frameloop="demand"` (sem loop infinito de frames em repouso), evitando consumo contínuo de GPU quando a cena está parada.

## Direção de arte · Black Plague

Os seis presets selecionáveis são `clovis`, `nelly`, `samson`, `ann`, `baldric` e `silas` (mantém-se também o antigo preset genérico `ranger` para compatibilidade). As referências locais orientaram armadura de placas com bordô, mangas de linho e cabelo cobre, barba clara e ombreiras pesadas, capuz com gola marfim e manto com barba clara, respectivamente. Para Silas, o [cartão do fabricante](https://cdn.svc.asmodee.net/production-zombicide/uploads/image-converter/2015/12/Zomb-Fan-ID-CARDS-3-6-Silas.webp) confirma cabelo cobre comprido, orelhas pontudas e roupa ocre. Os retratos SVG e a malha 3D são recriações estilizadas, não artes ou digitalizações oficiais.

As formas procedurais usam membros em cápsula, botas volumétricas, torso de perfil revolvido, capas abertas com dobras e feições arredondadas. O anel continua representando a cor do jogador, não a roupa. O equipamento na malha identifica visualmente o arquétipo: não representa o inventário real da partida. `CharacterPreview` permite inspecionar e girar a miniatura fora da mesa, com câmera fixa, demanda de frames e retrato de fallback se faltar WebGL.

As etiquetas 3D exibem o nome completo em maiúsculas por padrão. Somente uma substituição explícita em `shortTag` altera o texto.

Em uma zona com várias miniaturas e etiquetas sempre visíveis, os nomes ficam em duas colunas e o sobrevivente ativo recebe destaque dourado.
