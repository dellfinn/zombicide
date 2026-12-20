# Módulo Visual HUD (`apps/web/src/visual/hud/`)

Interface de HUD, ficha de sobrevivente, barra de ações, banner de resultado de combate, status de missão e registro cronológico de eventos para **Vigília de Cinzas**, construída em React 19 + TypeScript `strict` + CSS Modules + `lucide-react`.

Cartões atendidos: `C03`, `C07`, `C08`, `C11`, `C13` (`docs/casos.md`).

## Responsabilidade

- Exibir o estado projetado pelo servidor/motor (`CharacterSheetViewModel`, `ActionAvailability`, `MissionStatus`, `MissionObjective`, resultados de combate e eventos de partida) sem autorizar comandos localmente nem calcular regras de negócio na camada visual.
- Preservar a interação com o tabuleiro 3D/2D subjacente por meio de overlay com `pointer-events: none` no wrapper e `pointer-events: auto` apenas nos painéis interativos.
- Garantir acessibilidade (`aria-label`, `aria-live`, `role="tablist"`, foco por teclado `:focus-visible`, quebra segura de textos longos) e responsividade desktop/mobile com estética medieval sombria.

## Contratos Públicos (`index.ts`)

### Componentes React
- `GameHudLayout`: container overlay responsivo com slots `topSlot`, `bannerSlot`, `rightSlot`, `bottomSlot` e `logSlot`.
- `CharacterSheetPanel`: consome `readonly CharacterSheetViewModel[]`, permite alternância suave entre sobreviventes e recolhimento sem perder o mapa (`C03`), exibindo vida (`current/max`), ações restantes, XP, nível de perigo (`blue | yellow | orange | red`), pressão (`C13`), habilidades desbloqueadas e slots de mãos, armadura e mochila.
- `ActionBar`: botões para `move`, `search`, `equip`, `trade`, `attack`, `open_door`, `interact` (acender farol/interagir) e `end_turn`, espelhando exatamente `enabled`/`disabledReason` de `ActionAvailability` e emitindo `HudActionIntent`. Também oferece tooltip rico ao passar o mouse e inspetor interativo (`ItemDetailCard`) ao clicar em itens de Mão Esq., Mão Dir., Armadura ou Mochila, emitindo `HudInventoryAction` (troca atômica mão ↔ mochila mesmo com inventário 2/2 + 5/5 cheio, equipar, guardar, consumir comida +1 XP, conjurar encantamentos e descartar grátis).
- `ItemDetailCard`: carta flutuante medieval (modo tooltip ou inspetor interativo) que exibe arte, atributos de combate/armadura, tags táticas, descrição em PT-BR e botões de ação de inventário.
- `CombatResultBanner`: exibe resultado determinístico de ataque confirmado pelo servidor (dados rolados, limiar, acertos, dano aplicado, bloqueio por armadura, inimigos eliminados e XP ganho).
- `MissionStatusHud`: exibe rodada atual, fase (`players | enemies | spawn | ended`), jogador ativo, objetivo e faróis acesos, nível de pressão e banner de vitória/derrota (`C11`, `C13`).
- `EventLogPanel`: histórico cronológico pesquisável, filtrável por categoria, ordenável (`asc`/`desc`) e recolhível, com tradução de códigos de recusa via `explainCommandRejection`.

### Formatadores Puros & Fixtures
- `formatCharacterSheet`, `selectSurvivorSheet`, `mapActionBarItems`, `createHudActionIntent`, `formatCombatResult`, `formatMissionStatus`, `formatEventLog`, `resolveRejectionMessage`, `resolveItemDetails`, `formatItemSummaryText`, `computeItemActions`.
- Fixtures de desenvolvimento: `DEMO_CHARACTER_SHEETS`, `DEMO_COMBAT_RESULT`, `DEMO_MISSION_IN_PROGRESS`, `DEMO_EVENT_LOG`.

## Dependências

- React 19 (`react`), `lucide-react` (já instalados em `apps/web/package.json`).
- Tipos de contrato importados de `packages/engine/view/types.ts`, `packages/engine/missions/types.ts` e `packages/engine/characters/types.ts`.
- Nenhuma dependência externa adicional nem CSS global fora de `*.module.css`.

## Exemplo de Uso

```tsx
import { useState } from 'react'
import {
  ActionBar,
  CharacterSheetPanel,
  CombatResultBanner,
  DEMO_CHARACTER_SHEETS,
  DEMO_COMBAT_RESULT,
  DEMO_EVENT_LOG,
  DEMO_MISSION_IN_PROGRESS,
  EventLogPanel,
  GameHudLayout,
  MissionStatusHud,
  type HudActionIntent,
} from './visual/hud'

export function MatchHudOverlay() {
  const [selectedId, setSelectedId] = useState<string | null>('aldren')
  const [sheetOpen, setSheetOpen] = useState(true)
  const [combatResult, setCombatResult] = useState(DEMO_COMBAT_RESULT)

  const activeSheet =
    DEMO_CHARACTER_SHEETS.find(s => s.characterId === selectedId) ?? null

  function handleIntent(intent: HudActionIntent) {
    // Enviar intenção tipada ao servidor autoritativo (Socket.IO)
    console.log('Intenção enviada:', intent)
  }

  return (
    <GameHudLayout
      topSlot={<MissionStatusHud mission={DEMO_MISSION_IN_PROGRESS} />}
      bannerSlot={
        <CombatResultBanner
          result={combatResult}
          onDismiss={() => setCombatResult(null)}
        />
      }
      rightSlot={
        <CharacterSheetPanel
          sheets={DEMO_CHARACTER_SHEETS}
          selectedCharacterId={selectedId}
          onSelectCharacter={setSelectedId}
          isOpen={sheetOpen}
          onToggleOpen={setSheetOpen}
        />
      }
      logSlot={<EventLogPanel entries={DEMO_EVENT_LOG} />}
      bottomSlot={<ActionBar sheet={activeSheet} onIntent={handleIntent} />}
    />
  )
}
```

## Eventos Consumidos e Produzidos

- **Consumidos**: `CharacterSheetViewModel[]`, `MissionStatusView`, `CombatResultView | null`, `HudLogEntry[]`, `ActionBarExtraAvailability`.
- **Produzidos**:
  - `onIntent(intent: HudActionIntent)`: intenção tipada (`move`, `search`, `equip`, `trade`, `attack`, `open_door`, `interact`, `end_turn`) para envio ao servidor.
  - `onSelectCharacter(characterId: string)` e `onToggleOpen(open: boolean)`: alternância/recolhimento da ficha preservando o estado do mapa.
  - `onSelectItem(characterId, item)`: inspeção ou reorganização de equipamento.
  - `onDismiss()` / `onAcknowledgeOutcome()`: fechamento de banners informativos.

## Como Testar

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/hud/tests/*.test.ts
npm run build -w @vigilia/web
```

## Limitações e Integração Pendente

- **Integração na aplicação principal**: `apps/web/src/main.tsx` não é editado nesta branch; a composição final com o `<Canvas>` 3D e o cliente Socket.IO (`useRoom.ts`) será feita na etapa de integração.
- **Compatibilidade `explainCommandRejection`**: o `tsconfig.json` atual de `@vigilia/web` não habilita `allowImportingTsExtensions`, o que impede importar diretamente em tempo de execução arquivos `.ts` de `packages/engine/` no `tsc --noEmit`. Por isso, `resolveRejectionMessage` mantém paridade exata com `explainCommandRejection` (verificada em teste unitário contra `packages/engine/view/index.ts`) e aceita injeção opcional via prop `explainRejection`.
- **Atalhos de teclado globais**: os rótulos de atalho (`M`, `B`, `E`, `T`, `A`, `P`, `F`, `Enter`) estão exibidos e documentados nos botões; o listener global de teclado deve ser acoplado na camada de orquestração da cena para não conflitar com inputs de chat/lobby ou controles de câmera.
