# Inventário (`packages/engine/inventory`)

## Responsabilidade

Gerenciar busca, equipamento, desequipamento, descarte e trocas atômicas de exemplares físicos (`ItemInstance`), garantindo unicidade e conservação total de cartas (C07).

## Arquivos principais

- `errors.ts`: códigos de erro estáveis (`INVENTORY_ERROR_CODES`).
- `types.ts`: `InventoryState`, `InventoryEvent`, `SearchResult`, `TradeResult`, `ConservationCheck`.
- `inventory.ts`: `createInventory`, `searchItem`, `equipItem`, `unequipItem`, `discardItem`, `tradeItems`, `checkInventoryConservation`.
- `index.ts`: exportação pública.

## Contratos públicos

- `createInventory(ownerId, config?, initialItems?)`
- `searchItem(deck, inventory, options?)`
- `equipItem(inventory, instanceId, targetSlot?, definitions?)`
- `unequipItem(inventory, instanceId)`
- `discardItem(inventory, deck, instanceId)`
- `tradeItems(fromInventory, toInventory, offerInstanceIds, requestInstanceIds?, options?)`
- `checkInventoryConservation(deck, inventories, expectedTotal)`

## Invariantes

1. **Unicidade**: nenhum `instanceId` pode existir simultaneamente em dois locais incompatíveis.
2. **Atomicidade**: uma troca recusada (falta de espaço, item ausente, zona diferente ou referência duplicada) preserva ambos os inventários exatamente como estavam.
3. **Conservação**: `drawPile + discardPile + mãos + mochilas + armaduras === totalInicial`.
4. **Esgotamento explícito**: com pilha e descarte vazios, `searchItem` retorna `DECK_EXHAUSTED` sem criar cartas.

## Dependências

- `packages/engine/equipment/`

## Testes

```sh
deno test --no-config packages/engine/inventory/tests/
```
