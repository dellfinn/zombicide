# Sistema de Missões (`packages/engine/missions`)

## Responsabilidade

Separar `MissionDefinition` (cenário orientado a dados) de `MissionState` (execução), validar caminhos e recursos iniciais antes do início, avaliar vitória antes de derrota e bloquear comandos após o encerramento (C11 e C13).

## Cenários experimentais incluídos

- **Nível 1 (`createScenario1BeaconExit` — C11)**: acender o farol central e levar o grupo à saída; derrota se todas as luzes se apagarem ao fim da rodada.
- **Nível 2 (`createScenario2CartEscort` — C13)**: escoltar uma carroça entre dois pontos iluminados.
- **Nível 3 (`createScenario3HoldTwoBeacons` — C13)**: manter dois faróis ativos simultaneamente por uma rodada completa.

## Invariantes

1. Vitória é sempre avaliada antes da derrota em condições simultâneas.
2. Qualquer comando após `status !== 'in_progress'` é recusado com `MISSION_ALREADY_ENDED` preservando o estado final.
3. Perder uma luz aumenta `pressureLevel` sem alterar o cenário.
4. `resetMissionState` inicia uma nova tentativa limpa sem resíduos.

## Testes

```sh
deno test --no-config packages/engine/missions/tests/
```
