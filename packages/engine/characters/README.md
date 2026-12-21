# Personagens, Habilidades e Pressão (`packages/engine/characters`)

## Responsabilidade

Separar `CharacterDefinition` (estático) de `CharacterState` (mutável), implementar a progressão oficial de XP/Danger Level e escolha de skills (Orange 1-de-2, Red 1-de-3) de **Zombicide: Black Plague**, manter o catálogo oficial dos 6 sobreviventes core (`Ann`, `Baldric`, `Clovis`, `Nelly`, `Samson`, `Silas`), o glossário completo de skills (`SKILL_REGISTRY`) e os resolvedores puros de combate, defesa, movimento, busca, ações livres tipadas e ações especiais, além do controle de pressão da vila (C13).

## Contratos públicos

### Progressão Black Plague (Wave 1 → Wave 2)

- `getDangerLevelForXp(xp)` (`0–6 -> 'blue'`, `7–18 -> 'yellow'`, `19–42 -> 'orange'`, `43+ -> 'red'`)
- `createSurvivorState(survivorId, input)` / `startSurvivorTurn(survivor, baseActionsPerTurn?)`
- `awardSurvivorXp(survivor, deltaXp, customTree?)` — credita `+1 AP` imediato ao cruzar Blue → Yellow (`immediateBonusActions: 1`) e abre `pendingSkillChoices` ao cruzar Orange/Red sem escolher silenciosamente.
- `selectTierSkill(survivor, tier, skillId, customTree?)` — valida tier atingido, exclusividade e pertencimento à árvore oficial; credita imediatamente ações livres tipadas recém-escolhidas.

### Catálogo Core & Glossário de Skills

- `CORE_SURVIVOR_SKILL_TREES` / `CORE_SURVIVOR_DEFINITIONS` / `getCoreSurvivorSkillTree(survivorId)` / `getTierSkillOptions(survivorId, tier)`
- `SKILL_REGISTRY` / `ALL_SKILL_IDS` / `getSkillMetadata(skillId)` / `isKnownSkillId(skillId)`

### Resolvedores Puros de Habilidades

- `getSurvivorCombatModifiers(survivor, context)`
- `getSurvivorDefenseModifiers(survivor, context?)`
- `getSurvivorFreeActions(survivor)` / `canUseTypedFreeAction(pool, actionType)` / `consumeTypedFreeAction(survivor, actionType)`
- `getSurvivorMovementModifiers(survivor, context?)`
- `getSurvivorSearchModifiers(survivor)`
- `resolveAfterAttackHook(survivor, input)` (`Hit & run`, `Blitz`, `Reaper`)
- `resolveSpecialSkillAction(survivor, request)` (`Bloodlust`, `Charge`, `Sprint`, `Jump`, `Shove`, `Taunt`, `Born leader`, `Lifesaver`, `Medic`, `Lock it down`, `Loud`, `Transmutation`, `Break-in`, `Is that all you've got?`)

### Contratos legados preservados (C13)

- `createCharacterState(definition, input)` / `awardCharacterXp(state, definition, amount)`
- `getUnlockedSkills(definition, dangerLevel)` / `getSkillsForTrigger(state, definition, trigger)`
- `createPressureState(scenarioId)` / `recordLightLost(pressure, characters, delta?)`

## Invariantes

1. 100% puro, determinístico e serializável em JSON (sem DOM, React, Three.js ou efeitos colaterais).
2. Ações livres tipadas (`move`, `combat`, `melee`, `ranged`, `magic`, `enchantment`, `search`, `open_door`) nunca são colapsadas em AP genérico e nunca vazam entre tipos incompatíveis.
3. Os 6 sobreviventes core possuem exatamente 1 skill Blue, `+1 Action` no Yellow, 2 opções no Orange e 3 opções no Red.

## Testes

```sh
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test packages/engine/characters/tests/*.test.ts
```
