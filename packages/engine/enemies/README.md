# Inimigos e IA da Horda (`packages/engine/enemies`)

## Responsabilidade

Executar a Fase dos Zumbis de Zombicide: Black Plague em ordem global estrita (Ataques → Movimentos com Splitting → 2ª Ação dos Corredores → Necromancer Cabals Dark Ritual) e manter retrocompatibilidade com `activateHorde` (C09).

## Contratos públicos

- `resolveZombiesPhase(input: ZombiesPhaseInput): ZombiesPhaseResult`
- `activateHorde(state: HordeState): HordeActivationResult` (legado C09)
- `BLACK_PLAGUE_ENEMY_DEFINITIONS`, `getBlackPlagueZombieDamage`, `doesZombieIgnoreArmor`, `canZombieTypeSplit`
- Tipos: `EnemyDefinition`, `EnemyState`, `SurvivorTarget`, `HordeState`, `ZombiesPhaseInput`, `ZombiesPhaseResult`, `ZombieAttackRecord`, `ZombieMoveRecord`, `ZombieSplitRecord`, `EscapedNecromancerRecord`, `ZombiesPhaseEvent`.

## Invariantes

1. Ordem estrita global: Step 1 (todos os ataques) → Step 2 (todos os movimentos de quem não atacou, com Splitting) → Step 3 (2ª ação global dos Runners presentes no início) → Step 4 (Necromancer Cabals Dark Ritual a alcance 0–1).
2. Abominação causa sempre `damage: 1` e `ignoresArmor: true`; Abominação e Necromante nunca sofrem Splitting.
3. Sobreviventes com `invisible: true` são ignorados para Linha de Visão e ataques.
4. Alocação de ferimentos respeita `woundAllocation` escolhido pelo jogador por zona (fallback determinístico por menor ID).
5. Execução 100% pura, determinística e serializável em JSON.

## Testes

```sh
node --test packages/engine/enemies/tests/*.test.ts
```
