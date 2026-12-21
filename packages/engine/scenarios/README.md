# Catálogo de Cenários Jogáveis e Fábrica de Partida (`packages/engine/scenarios`)

Módulo 100% puro e determinístico (sem DOM, React, Three.js, Socket.IO, I/O ou `Math.random()`) responsável por fornecer o catálogo oficial de cenários jogáveis (`0` a `10`) e instanciar o estado inicial completo de uma partida pronto para o servidor autoritativo e para os seletores de `packages/engine/view/`.

## Cenários incluídos (`SCENARIO_CATALOG`)

| Nº   | ID                               | Peças                                | Grade | Objetivo          | Referência                         |
| ---- | -------------------------------- | ------------------------------------ | ----- | ----------------- | ---------------------------------- |
| `0`  | `scenario-0-tutorial`            | `4V, 9R`                             | `2×1` | `beacon_and_exit` | Quest 0 · Danse Macabre            |
| `1`  | `scenario-1-beacon-exit`         | `1V, 2R, 8V, 9V`                     | `2×2` | `beacon_and_exit` | Quest 1 · Big Game Hunting (`C11`) |
| `2`  | `scenario-2-cart-escort`         | `4V, 5R, 7V, 8R`                     | `2×2` | `escort_cart`     | Quest 2 · The Black Book (`C13`)   |
| `3`  | `scenario-3-hold-beacons`        | `1R, 2R, 3V, 4V, 5R, 9V`             | `3×2` | `hold_beacons`    | Quest 3 · The Shepherds (`C13`)    |
| `4`  | `scenario-4-citadel-siege`       | `1R, 2R, 3R, 5R, 6R, 8R`             | `3×2` | `beacon_and_exit` | Quest 4 · Famine                   |
| `5`  | `scenario-5-commandry`           | `4R, 5R, 6R, 7R, 8R, 9R`             | `2×3` | `beacon_and_exit` | Quest 5 · The Commandry            |
| `6`  | `scenario-6-in-caligine-abditus` | `2R, 3R, 5R, 6R, 8R, 9V`             | `2×3` | `beacon_and_exit` | Quest 6 · In Caligine Abditus      |
| `7`  | `scenario-7-dead-trail`          | `1R, 2R, 3V, 4R, 5V, 6V`             | `2×3` | `escort_cart`     | Quest 7 · Dead Trail               |
| `8`  | `scenario-8-evil-temple`         | `1V, 2R, 4R, 5R, 8R, 9V`             | `3×2` | `hold_beacons`    | Quest 8 · The Evil Temple          |
| `9`  | `scenario-9-hellhole`            | `1V, 2R, 6V, 7R, 8V, 9R`             | `3×2` | `hold_beacons`    | Quest 9 · The Hellhole             |
| `10` | `scenario-10-trial-by-fire`      | `1V, 2R, 3R, 4V, 5R, 6R, 7R, 8V, 9V` | `3×3` | `beacon_and_exit` | Quest 10 · Trial by Fire           |

## API pública (`index.ts`)

- **`SCENARIO_CATALOG`**: lista imutável e ordenada dos `ScenarioSpec` de `0` a `10` (com todas as 18 faces oficiais `1R`–`9V` em `TILE_DEFINITIONS`).
- **`getScenarioSpec(scenarioId)`**: busca um cenário por número (`0..10`) ou por `ScenarioId`, retornando cópia isolada (`structuredClone`).
- **`listScenarioSummaries()`**: retorna metadados leves (`ScenarioSummary[]`) para seleção no lobby.
- **`createPlayableMatch(input: CreatePlayableMatchInput): PlayableMatchState`**:
  1. Monta o tabuleiro modular com `assembleBoardGraph`, exigindo `mismatches.length === 0` e grafo válido via `validateGraph`.
  2. Constrói e valida a `MissionDefinition` via `validateMissionDefinition` e cria o `MissionState` com `createMissionState`.
  3. Separa estritamente `playerId` (`controllerId`) de `characterId` (`entity.id` / `CharacterState.characterId`), instanciando personagens, posições iniciais válidas e inventários iniciais.
  4. Embaralha o baralho de equipamentos **uma única vez** usando `createSeededRandom(seed)` (ou `input.random`), validando a conservação total de cartas via `checkInventoryConservation`.
  5. Inicializa as reservas finitas de miniaturas por tipo via `createSpawnState`, validando a conservação via `checkPoolConservation`.
  6. Retorna um snapshot 100% serializável em JSON, compatível diretamente com `projectBoardView` e `projectCharacterSheet`.
- **Catálogos padrão**: `TILE_DEFINITIONS`, `DEFAULT_CHARACTER_CATALOG`, `DEFAULT_ITEM_DEFINITIONS`, `DEFAULT_EQUIPMENT_ENTRIES`, `DEFAULT_ENEMY_DEFINITIONS`.

## Validação local

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test packages/engine/scenarios/tests/*.test.ts
deno test --no-config packages/engine/scenarios/tests/scenarios.test.ts
npm run build -w @vigilia/engine
```
