# Projeção / ViewModel da Mesa e Fichas (`packages/engine/view`)

## Responsabilidade

Transformar o estado puro do motor (`navigation`, `characters`, `inventory`, `missions`, `enemies`) em ViewModels serializáveis prontos para consumo direto em `apps/web/` (React, Canvas 2D ou Three.js), sem conter lógica de DOM ou renderização (Entrega D · C02/C03).

## Contratos públicos

- `projectBoardView(input): BoardViewModel`
- `projectCharacterSheet(input): CharacterSheetViewModel`
- `explainCommandRejection(code, fallback?)`

## Invariantes

1. Zonas com `totalMiniatures > 1` sinalizam `isCrowded: true` e `crowdBadge` com a contagem exata mesmo com sobreposição visual.
2. Trocar o personagem consultado altera retrato/equipamentos/habilidades/indicadores sem mutar o estado da mesa ou perder `selectedZoneId`.
3. Toda ação indisponível inclui `disabledReason` legível em português.

## Testes

```sh
deno test --no-config packages/engine/view/tests/
```
