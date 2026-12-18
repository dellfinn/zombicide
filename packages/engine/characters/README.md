# Personagens, Habilidades e Pressão (`packages/engine/characters`)

## Responsabilidade

Separar `CharacterDefinition` (estático) de `CharacterState` (mutável), compor habilidades por gatilho (`SkillTrigger`) sem código arbitrário e controlar a pressão da vila ao perder luzes sem mudar o cenário (C13).

## Contratos públicos

- `createCharacterState(definition, input)`
- `awardCharacterXp(state, definition, amount)`
- `getUnlockedSkills(definition, dangerLevel)` / `getSkillsForTrigger(state, definition, trigger)`
- `createPressureState(scenarioId)` / `recordLightLost(pressure, characters, delta?)`

## Invariantes

1. Habilidades são puramente declarativas (`SkillEffect`), sem `eval` ou dependências circulares.
2. Perder uma luz incrementa `pressure.level` e sincroniza `character.pressureLevel` em todas as fichas mantendo `pressure.scenarioId` inalterado.

## Testes

```sh
deno test --no-config packages/engine/characters/tests/
```
