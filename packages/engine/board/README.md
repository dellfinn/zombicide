# Montador Modular de Peças (`packages/engine/board`)

## Responsabilidade

Separar peças físicas (`TileDefinition`) de zonas internas, transformar coordenadas, direções, portas, paredes e conectores de borda nas quatro rotações (`0°`, `90°`, `180°`, `270°`), validar encaixes entre conectores opostos coincidentes e compilar a matriz de peças em um `NavigationGraph` pronto para o motor (Entrega C · C01/C02).

## Contratos públicos

- `assembleBoardGraph(definitions, placements): AssembledBoardResult`
- `rotateCardinal`, `oppositeCardinal`, `rotateDirection`, `rotateLocalCoord`, `matchingOppositeSlot`

## Invariantes

1. Uma peça física pode conter múltiplas zonas (`gridSize × gridSize`).
2. Apenas conectores em bordas opostas e slots coincidentes (`slotB === gridSize - 1 - slotA`) geram conexões entre peças.
3. Paredes entre módulos bloqueiam passagem e visão; conectores abertos sem par oposto são reportados em `mismatches`.
4. Trocar de face ou rotacionar uma peça atualiza automaticamente coordenadas globais (`zonesLayout`) e conectividade do grafo.

## Dependências

- `packages/engine/navigation/`

## Testes

```sh
deno test --no-config packages/engine/board/tests/
```
