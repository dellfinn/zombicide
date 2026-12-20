import { startSurvivorTurn, type CharacterState } from '../../characters/index.ts'
import { reloadAllWeaponsEndPhase } from '../../combat/index.ts'
import { applyMissionCommand } from '../../missions/index.ts'
import { dispatchSoloCommand } from '../solo.ts'
import {
  highestDangerLevel,
  syncMissionSurvivors,
  syncNavigationEntities,
} from '../solo/stateSync.ts'
import { buildReloadableWeaponsList } from '../solo/weapons.ts'
import type { SoloMatchState } from '../types.ts'
import {
  emptyResult,
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugDrawnCardView,
  type DebugEnemyMoveRecord,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from './types.ts'

/**
 * Executa isoladamente o Passo 3 (End Phase): recarga gratuita de armas, restaura ações (PA),
 * limpa fichas de ruído/invisibilidade, rotaciona First Player Token e avança a rodada.
 */
export function debugRunEndPhase(state: SoloMatchState): DebugStepSummary {
  const reloadRes = reloadAllWeaponsEndPhase(buildReloadableWeaponsList(state))

  const workingCharacters: Record<string, CharacterState> = { ...state.match.characters }
  for (const p of state.match.participants) {
    const ch = workingCharacters[p.characterId]
    const def = state.match.characterDefinitions[p.characterId]
    if (ch && ch.health > 0 && def) {
      workingCharacters[p.characterId] = startSurvivorTurn(ch, def.baseActionsPerTurn)
    }
  }

  const aliveTurnOrder = state.match.turnOrder.filter(pid => {
    const p = state.match.participants.find(item => item.playerId === pid)
    return p ? workingCharacters[p.characterId].health > 0 : false
  })
  const nextFirstPlayerIndex =
    aliveTurnOrder.length > 0 ? (state.firstPlayerIndex + 1) % aliveTurnOrder.length : 0
  const nextFirstPlayerId = aliveTurnOrder[nextFirstPlayerIndex] ?? state.match.turnOrder[0]

  const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: 'END_ROUND',
  })
  const finalMission = endRoundRes.ok
    ? endRoundRes.state
    : { ...syncedMission, round: state.match.round + 1 }

  const nextState: SoloMatchState = {
    ...state,
    firstPlayerIndex: nextFirstPlayerIndex,
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      round: finalMission.round,
      activePlayerId: nextFirstPlayerId,
      navigation: syncNavigationEntities(
        state.match.navigation,
        workingCharacters,
        nextFirstPlayerId,
      ),
      mission: finalMission,
      characters: workingCharacters,
      noiseByZone: {},
      completedTurnPlayerIds: [],
      searchedThisTurnByChar: {},
      freeMoveUsedByChar: {},
    },
    stats: {
      ...state.stats,
      roundsCompleted: state.stats.roundsCompleted + 1,
    },
  }

  const nextFirstParticipant = state.match.participants.find(p => p.playerId === nextFirstPlayerId)
  const msg = `Passo 3 (End Phase): Rodada ${finalMission.round} iniciada · 1º Jogador: ${nextFirstParticipant?.displayName ?? nextFirstPlayerId} · Ruído limpo · ${reloadRes.reloadedWeaponIds.length} arma(s) recarregada(s).`

  return emptyResult(nextState, msg, true, [
    {
      id: nextEventId('end-phase'),
      category: 'phase',
      title: `End Phase → Rodada ${finalMission.round}`,
      detail: msg,
    },
  ])
}

/**
 * Simula o fim de rodada completo usando o comando real `end_turn` do motor (`dispatchSoloCommand`),
 * passando os turnos restantes dos sobreviventes até acionar toda a Fase dos Zumbis + Spawn + End Phase.
 */
export function debugRunFullRoundEnd(state: SoloMatchState): DebugStepSummary {
  if (state.match.mission.status !== 'in_progress') {
    return emptyResult(
      state,
      `Partida já encerrada (${state.match.mission.status}). Reinicie um preset para simular novamente.`,
      false,
    )
  }

  const prevEnemiesById = new Map(state.match.enemies.map(e => [e.id, e]))
  const prevHealthByChar = new Map(
    Object.entries(state.match.characters).map(([id, c]) => [id, c.health]),
  )
  const dangerLevelBefore = highestDangerLevel(Object.values(state.match.characters))

  let current = state
  let roundResolution: ReturnType<typeof dispatchSoloCommand>['roundResolution'] = undefined
  let guard = 0
  const maxTurns = Math.max(12, state.match.participants.length + 2)

  while (guard < maxTurns && current.match.mission.status === 'in_progress') {
    guard += 1
    const res = dispatchSoloCommand(current, { type: 'end_turn' })
    if (!res.ok) {
      return emptyResult(current, res.message, false)
    }
    current = res.state
    if (res.roundResolution) {
      roundResolution = res.roundResolution
      break
    }
  }

  const events: DebugSimulationEvent[] = []
  const enemyMoves: DebugEnemyMoveRecord[] = []
  const newlyDeadSurvivorIds: string[] = []

  if (roundResolution?.enemyMoves && roundResolution.enemyMoves.length > 0) {
    for (const mv of roundResolution.enemyMoves) {
      enemyMoves.push({
        enemyId: mv.enemyId,
        typeId: mv.typeId,
        fromZoneId: mv.fromZoneId,
        toZoneId: mv.toZoneId,
        step: mv.step,
      })
      events.push({
        id: nextEventId('full-move'),
        category: 'move',
        title: `${getEnemyTypeLabelPt(mv.typeId)} andou (${mv.fromZoneId} → ${mv.toZoneId})`,
        detail: `${mv.enemyId} · ${mv.step === 'runner_second_action' ? '2ª ação de Corredor' : 'Movimento normal'}`,
        fromZoneId: mv.fromZoneId,
        toZoneId: mv.toZoneId,
        zoneId: mv.toZoneId,
        enemyId: mv.enemyId,
      })
    }
  } else {
    for (const enemy of current.match.enemies) {
      const prev = prevEnemiesById.get(enemy.id)
      if (prev && prev.zoneId !== enemy.zoneId) {
        enemyMoves.push({
          enemyId: enemy.id,
          typeId: enemy.typeId,
          fromZoneId: prev.zoneId,
          toZoneId: enemy.zoneId,
          step: 'first_action',
        })
        events.push({
          id: nextEventId('full-move'),
          category: 'move',
          title: `${getEnemyTypeLabelPt(enemy.typeId)} andou (${prev.zoneId} → ${enemy.zoneId})`,
          detail: `${enemy.id} moveu-se na Fase dos Zumbis.`,
          fromZoneId: prev.zoneId,
          toZoneId: enemy.zoneId,
          zoneId: enemy.zoneId,
          enemyId: enemy.id,
        })
      }
    }
  }

  const attacks = roundResolution?.enemyAttacks ?? []
  for (const atk of attacks) {
    const survivorName =
      current.match.characterDefinitions[atk.targetSurvivorId]?.name ?? atk.targetSurvivorId
    const armorNote = atk.armorIgnored
      ? 'ignora armadura'
      : atk.blockedByArmor
        ? `bloqueado pela armadura (${atk.armorThreshold}+)`
        : atk.armorThreshold
          ? `armadura ${atk.armorThreshold}+ [${(atk.armorRolls ?? []).join(', ')}]`
          : 'sem armadura'
    events.push({
      id: nextEventId('full-atk'),
      category: 'attack',
      title: `Zumbi (${atk.enemyId}) atacou ${survivorName}`,
      detail: `Zona ${atk.zoneId} · Dano: ${atk.damageApplied} (${armorNote}) · HP: ${atk.remainingHealth}`,
      zoneId: atk.zoneId,
      enemyId: atk.enemyId,
      survivorId: atk.targetSurvivorId,
    })
  }

  for (const [charId, ch] of Object.entries(current.match.characters)) {
    const prevHp = prevHealthByChar.get(charId) ?? 0
    if (prevHp > 0 && ch.health <= 0) {
      newlyDeadSurvivorIds.push(charId)
      const name = current.match.characterDefinitions[charId]?.name ?? charId
      events.push({
        id: nextEventId('full-death'),
        category: 'death',
        title: `${name} morreu!`,
        detail: `Eliminado na Rodada ${roundResolution?.roundCompleted ?? state.match.round}. Inventário descartado.`,
        zoneId: ch.zoneId,
        survivorId: charId,
      })
    }
  }

  const spawned = roundResolution?.spawnedEnemies ?? []
  const drawnCards: DebugDrawnCardView[] = roundResolution?.drawnSpawnCards
    ? roundResolution.drawnSpawnCards
        .map((rec): DebugDrawnCardView | null => {
          const card = current.zombieDeck.cardsById[rec.cardId]
          if (!card) return null
          return {
            card,
            zoneId: rec.zoneId,
            dangerLevel: dangerLevelBefore,
            wrapAroundPass: rec.wrapAroundPass,
            reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
            effectSummary: formatZombieCardEffect(card, dangerLevelBefore),
            spawnedCount: rec.spawnedEnemyIds.length,
            spawnedEnemyIds: rec.spawnedEnemyIds,
          }
        })
        .filter((c): c is DebugDrawnCardView => c !== null)
    : (roundResolution?.drawnSpawnCardIds ?? [])
        .map((cardId, idx): DebugDrawnCardView | null => {
          const card = current.zombieDeck.cardsById[cardId]
          if (!card) return null
          const activeTokens = current.spawnTokens.filter(t => t.active)
          const zoneId =
            activeTokens[idx % Math.max(1, activeTokens.length)]?.zoneId ??
            current.match.spawnZones[0] ??
            ''
          return {
            card,
            zoneId,
            dangerLevel: dangerLevelBefore,
            wrapAroundPass: idx >= activeTokens.length,
            reshuffledBeforeDraw: false,
            effectSummary: formatZombieCardEffect(card, dangerLevelBefore),
            spawnedCount: 0,
            spawnedEnemyIds: [],
          }
        })
        .filter((c): c is DebugDrawnCardView => c !== null)

  for (const cardView of drawnCards) {
    events.push({
      id: nextEventId('full-card'),
      category: 'card',
      title: `Carta comprada: ${cardView.card.id} (${cardView.card.labelPt})`,
      detail: `Nível ${cardView.dangerLevel.toUpperCase()}: ${cardView.effectSummary}`,
      zoneId: cardView.zoneId,
      cardId: cardView.card.id,
    })
  }

  for (const sp of spawned) {
    events.push({
      id: nextEventId('full-spawn'),
      category: 'spawn',
      title: `Reforço: ${getEnemyTypeLabelPt(sp.typeId)} em ${sp.zoneId}`,
      detail: `Inimigo ${sp.id} entrou no tabuleiro.`,
      zoneId: sp.zoneId,
      enemyId: sp.id,
    })
  }

  const msg = roundResolution
    ? `Fim da Rodada ${roundResolution.roundCompleted} → Rodada ${roundResolution.nextRound}: ${roundResolution.activatedEnemyCount} ativação(ões), ${attacks.length} ataque(s), ${enemyMoves.length} movimento(s), ${drawnCards.length} carta(s), ${spawned.length} reforço(s).`
    : 'Fim de rodada executado.'

  events.push({
    id: nextEventId('full-phase'),
    category: 'phase',
    title: `Rodada ${current.match.round} iniciada`,
    detail: msg,
  })

  return {
    ok: true,
    state: current,
    message: msg,
    events,
    drawnCards,
    enemyMoves,
    enemyAttacks: attacks,
    spawnedEnemies: spawned,
    newlyDeadSurvivorIds,
    extraActivations: roundResolution?.extraActivations ?? [],
  }
}
