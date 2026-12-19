# Reforços, Baralho de Zumbis (54 Cartas) e Necromantes (`packages/engine/spawning`)

## Responsabilidade

Controlar o estoque físico de miniaturas por tipo de inimigo (C10), o baralho oficial de 54 cartas de Zumbicide: Black Plague (`Z01–Z54`), a resolução de Spawn em ordem horária (Double Spawn encadeado e wrap-around, Colored Spawn Zones, 7+ sobreviventes), o Spawn de Prédios (sem `vault`) e o ciclo de vida dos Necromantes.

## Contratos públicos

- Estoque finito: `createSpawnState`, `resolveSpawn`, `returnSpawnedEnemyToReserve`, `removeSpawnedEnemyPermanently`, `checkPoolConservation`, `BLACK_PLAGUE_CORE_MINIATURES`.
- Baralho oficial (54 cartas `Z01–Z54`): `BLACK_PLAGUE_ZOMBIE_DECK`, `createZombieDeckState`, `drawZombieCard`, `checkZombieDeckConservation`.
- Spawn Step & Prédio: `resolveSpawnStep`, `resolveBuildingSpawn`.
- Necromante & 7+ sobreviventes: `spawnNecromancer`, `resolveNecromancerEscape`, `resolveNecromancerKillReward`, `getAdditionalSpawnTokensForSurvivors`, `getSpawnTokenDefeatLimit`, `applySevenPlusSurvivorsScaling`.

## Invariantes

1. Conservação de miniaturas: `initialTotal === available + onBoard + specialReserve + permanentlyRemoved`.
2. Conservação do baralho: `drawPile.length + discardPile.length === 54` (`36 Standard + 4 Extra Activation + 6 Necromancer + 8 Double Spawn`), com reembaralhamento automático ao esvaziar `drawPile`.
3. `Extra Activation` (`Z37–Z40`) não tem efeito no nível `blue`.
4. `resolveBuildingSpawn` nunca spawna em zonas `'vault'` e usa exclusivamente o Zombie Deck oficial.

## Testes

```sh
node --test packages/engine/spawning/tests/*.test.ts
```
