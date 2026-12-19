# Inventário (`packages/engine/inventory`)

## Responsabilidade

Gerenciar inventário oficial de 8 slots do Black Plague (2 mãos + 1 corpo + 5 mochila), regra "Three Hands", busca com inventário cheio, descarte gratuito, consumo de comida por XP, morte de sobrevivente, reorganização atômica e trocas assimétricas/unidirecionais preservando conservação total de exemplares.

## Arquivos principais

- `errors.ts`: códigos de erro estáveis (`INVENTORY_ERROR_CODES`).
- `types.ts`: `InventoryState`, `InventoryEvent`, `SearchResult`, `ReorganizeOperation`, `TradeAndReorganizePlan`, `ConservationCheck`.
- `inventory.ts`: operações puras de inventário e validação de slots.
- `index.ts`: exportação pública.

## Contratos públicos

- `DEFAULT_HAND_CAPACITY = 2`, `DEFAULT_BACKPACK_CAPACITY = 5` (total 8 slots)
- `createInventory(ownerId, config?, initialItems?)`
- `canEquipInBodySlot(card, context?)` — aceita armaduras ou arma especial "Three Hands" do personagem
- `canUseCardEffectInSlot(card, slot, context?)` — valida ícones In Hand, Body e In Backpack
- `searchItem(deck, inventory, options?)` — respeita detecção de emboscada `Aaahh!!` sem ocupar slot
- `resolveSearchLoot(inventory, drawnCard, discardCardId?, options?)` — acomoda compra com inventário cheio (8/8)
- `equipItem(inventory, instanceId, targetSlot?, definitions?, bodyContext?)`
- `unequipItem(inventory, instanceId)`
- `discardItem(inventory, deck, instanceId)`
- `discardItemFree(inventory, cardId)`
- `clearInventoryToDiscard(inventory)`
- `consumeFoodForXp(inventory, cardId, definitions?)`
- `reorganizeInventory(inventory, operations, options?)`
- `tradeItems(fromInventory, toInventory, offerInstanceIds, requestInstanceIds?, options?)`
- `tradeAndReorganize(invA, invB, plan)`
- `checkInventoryConservation(deck, inventories, expectedTotal)`

## Invariantes

1. **Unicidade**: nenhum `instanceId` pode existir simultaneamente em dois locais incompatíveis.
2. **Atomicidade**: qualquer reorganização ou troca inválida preserva os inventários originais intactos.
3. **Conservação**: `drawPile + discardPile + removedVaultCards + mãos + mochilas + corpo === totalInicial`.
4. **Esgotamento explícito**: com pilha e descarte elegível vazios, `searchItem` retorna `DECK_EXHAUSTED` sem criar cartas.

## Dependências

- `packages/engine/equipment/`

## Testes

```sh
node --test packages/engine/inventory/tests/*.test.ts
```
