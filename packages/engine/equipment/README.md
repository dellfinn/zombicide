# Equipamentos e Baralho (`packages/engine/equipment`)

## Responsabilidade

Separar definições estáticas (`ItemDefinition`) de exemplares físicos únicos (`ItemInstance`) e gerenciar pilhas de compra e descarte sem fabricar ou duplicar cartas.

## Arquivos principais

- `types.ts`: contratos de definição, exemplar, baralho e resultado de compra.
- `deck.ts`: `createEquipmentDeck`, `shuffleInstances`, `drawEquipmentCard`, `discardEquipmentCard`.
- `index.ts`: exportação pública do módulo.

## Contratos públicos

- `createEquipmentDeck(entries, random?)`
- `shuffleInstances(items, random?)`
- `drawEquipmentCard(deck, options?)`
- `discardEquipmentCard(deck, card)`

## Invariantes

1. Cada `ItemInstance` possui `instanceId` único (`<definitionId>#<n>`).
2. `drawEquipmentCard` nunca cria cartas extras; quando pilha e descarte estão vazios (ou reembaralhamento desativado), retorna `{ ok: false, errorCode: 'DECK_EXHAUSTED' }`.
3. Todas as operações são puras e imutáveis.

## Dependências

Nenhuma dependência externa.

## Testes

```sh
deno test --no-config packages/engine/inventory/tests/
```
