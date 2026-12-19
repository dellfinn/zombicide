# Equipamentos e Baralho (`packages/engine/equipment`)

## Responsabilidade

Separar definições estáticas (`ItemDefinition`) de exemplares físicos únicos (`ItemInstance`) e gerenciar pilhas de compra, descarte e segregação de artefatos de Vault (`removedVaultCards`) sem fabricar ou duplicar cartas.

## Arquivos principais

- `types.ts`: contratos de definição (`vault`, `slotRestriction`, `xpBonus`, `kind`), exemplar, baralho e resultado de compra (`ambush`, `spawnType`).
- `deck.ts`: `createEquipmentDeck`, `shuffleInstances`, `drawEquipmentCard`, `discardEquipmentCard`, `isVaultCard`, `isAaahhCard`, `countDeckCards`.
- `index.ts`: exportação pública do módulo.

## Contratos públicos

- `createEquipmentDeck(entries, random?)`
- `shuffleInstances(items, random?)`
- `drawEquipmentCard(deck, options?)` — `reshuffleDiscardWhenEmpty` default `true` (Black Plague); exclui `vault: true` do reembaralhamento; detecta `Aaahh!!` (`kind === 'event'`), descarta imediatamente para `discardPile` e retorna `{ ambush: true, spawnType: 'walker', card }`.
- `discardEquipmentCard(deck, card)` — segrega cartas `vault: true` em `removedVaultCards`.
- `isVaultCard(cardOrDef, definitions?)`
- `isAaahhCard(cardOrDef, definitions?)`
- `countDeckCards(deck)`

## Invariantes

1. Cada `ItemInstance` possui `instanceId` único (`<definitionId>#<n>`).
2. `drawEquipmentCard` nunca cria cartas extras; quando pilha e descarte elegível estão vazios, retorna `{ ok: false, errorCode: 'DECK_EXHAUSTED' }`.
3. Cartas `vault: true` nunca entram no reembaralhamento do baralho padrão.
4. Todas as operações são puras e imutáveis.

## Dependências

Nenhuma dependência externa.

## Testes

```sh
node --test packages/engine/equipment/tests/*.test.ts
```
