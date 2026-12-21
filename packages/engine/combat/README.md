# Sistema de Combate e Encantamentos (`packages/engine/combat`)

## Responsabilidade

Resolver combate corpo a corpo, à distância e mágico de **Zombicide: Black Plague**, além de recarga de armas, armas Dual, testes de Armadura/Escudo, Dragon Fire (`dragon-bile` + `torch`) e Encantamentos (`healing`, `invisibility`, `repulse`, `speed`), mantendo o módulo 100% puro, determinístico (RNG injetável) e serializável em JSON.

## Contratos públicos

### Combate Clássico (C08 — retrocompatível)

- `validateAttack(state, command)`
- `resolveAttack(state, command, random)`
- `COMBAT_ERROR_CODES`

### Combate Black Plague por Zona (`zone-combat.ts`)

- `resolveCombatAttack(input)` — alvo por zona, prioridade oficial Ranged/Magic (Walker → Fatty/Abomination com tie-break → Runner → Necromancer), escolha livre em Melee, Dual Weapons (incluindo Dual Daggers = 4 dados), perfis duplos (ex.: `orcish-crossbow`), reroll de munição (`plenty-of-arrows`/`plenty-of-bolts`) antes do Friendly Fire, Friendly Fire em erros de Ranged/Magic, ruído e estado `unloaded`.
- `calculateAttackDice(primary, secondary?, attackMode?, diceBonus?)`
- `getZombieTargetingPriority(category, fattyAbominationTieBreak?)`
- `sortEnemiesByTargetingPriority(enemies, fattyAbominationTieBreak?)`
- `BLACK_PLAGUE_WEAPON_PROFILES`

### Recarga e Dual (`reload.ts`)

- `canFireWeapon(weaponState, attackMode?)`
- `markWeaponsUnloaded(weapons, firedWeaponIds)`
- `reloadWeapons(weapons, targetWeaponIds)` — recarrega 1 arma ou par Dual em 1 AP.
- `reloadAllWeaponsEndPhase(weapons)` — recarga gratuita na End Phase.
- `isDualWeaponPair(primary, secondary)` / `isDaggerWeapon(weapon)`

### Armadura e Escudo (`armor.ts`)

- `resolveArmorSave({ wounds, armorTarget, shieldTarget, hasShield, mode, ignoresArmor, ironHideBonus, rng })` — escolha mutuamente exclusiva entre `armor_with_shield_reroll` (rola no valor da Armadura e rerola falhos juntos 1 vez) e `shield_only` (rola no 4+ do Escudo sem reroll); `ignoresArmor: true` ignora ambos sem consumir RNG.

### Dragon Fire (`dragon-fire.ts`)

- `placeDragonBileToken(tokens, targetZoneId, maxTokens = 4, options?)` — teto de 4 tokens no tabuleiro, sem ruído.
- `resolveDragonFireIgnition({ targetZoneId, dragonBileTokens, zombiesInZone, survivorsInZone, throwerSurvivorId })` — elimina todos os zumbis e sobreviventes na zona ignorando armadura, sem ruído, e atribui todo o XP dos zumbis ao lançador da Tocha.

### Encantamentos (`enchantments.ts`)

- `castEnchantment(input)` — suporta `healing`, `invisibility`, `repulse` e `speed`, exigindo equipamento em Mão, LoS, alcance 0–1 e limite de 1 conjuração por turno por cópia equipada.

## Invariantes

1. **Validação antes do sorteio**: qualquer ataque inválido (arma descarregada, fora de alcance, sem LoS, par Dual inválido, turno inválido, alvo inexistente/derrotado ou sem ações) faz **0 chamadas** à fonte `rng` e preserva o estado anterior.
2. **Reprodutibilidade**: com o mesmo `RandomSource`, dois clientes produzem exatamente o mesmo resultado.
3. **Armadura e Escudo mutuamente exclusivos**: jamais combina o `4+` do Escudo com o reroll do Escudo.
4. **Conservação de tokens de Dragon Bile**: nunca excede `maxTokens` (padrão 4).

## Dependências

- `packages/engine/navigation/`
- `packages/engine/random/`

## Testes

```sh
node --test packages/engine/combat/**/*.test.*
deno test --no-config --allow-read --allow-write --allow-env packages/engine/combat/tests/
```
