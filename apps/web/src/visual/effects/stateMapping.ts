import type {
  BeaconVisualState,
  ClassifiedDie,
  DiceRollClassification,
  DiceTrayCombatSummary,
  DiceTraySummaryView,
  DoorState,
  DoorVisualState,
  MissionObjective,
  MissionObjectiveMarkerDescriptor,
  NoiseIntensityTier,
  NoiseTokenVisualState,
  ObjectiveBeaconStatus,
  ObjectiveMarkerVariant,
  SpawnZoneVariant,
  SpawnZoneVisualState,
} from './types'

export function getDoorVisualState(state: DoorState): DoorVisualState {
  switch (state) {
    case 'open':
      return {
        state,
        frameColor: '#5c4330',
        leafColor: '#7a583b',
        accentColor: '#7bc96f',
        emissiveColor: '#2d5c2a',
        emissiveIntensity: 0.25,
        leafOpenAngle: Math.PI * 0.42,
        symbol: 'open_arch',
        symbolGlyph: '○',
        label: 'Porta aberta',
        canRequestOpen: false,
      }
    case 'locked':
      return {
        state,
        frameColor: '#3a3438',
        leafColor: '#2d292d',
        accentColor: '#c94a4a',
        emissiveColor: '#6b1d1d',
        emissiveIntensity: 0.35,
        leafOpenAngle: 0,
        symbol: 'locked_padlock',
        symbolGlyph: '✕',
        label: 'Porta trancada',
        canRequestOpen: false,
      }
    case 'closed':
    default:
      return {
        state: 'closed',
        frameColor: '#4c3525',
        leafColor: '#69442b',
        accentColor: '#e0a94d',
        emissiveColor: '#6e4714',
        emissiveIntensity: 0.2,
        leafOpenAngle: 0,
        symbol: 'closed_latch',
        symbolGlyph: '▪',
        label: 'Porta fechada',
        canRequestOpen: true,
      }
  }
}

export function getBeaconVisualState(
  status: ObjectiveBeaconStatus,
  variant: ObjectiveMarkerVariant = 'beacon',
): BeaconVisualState {
  if (variant === 'cart') {
    const isCompleted = status === 'completed'
    const isLit = status === 'lit' || isCompleted
    return {
      status,
      variant,
      baseColor: '#5d3e28',
      metalColor: isCompleted ? '#e0b85c' : '#4a4d52',
      flameColor: isCompleted ? '#ffe08a' : '#ff9f3f',
      emissiveColor: isCompleted ? '#b88628' : '#a85a1c',
      emissiveIntensity: isCompleted ? 0.55 : isLit ? 0.35 : 0.08,
      lightColor: isCompleted ? '#ffd87a' : '#ff9f43',
      lightIntensity: isLit ? 1.8 : 0,
      lightDistance: 3.4,
      hasFlame: isLit,
      pulseSpeed: isLit ? 1.8 : 0,
      symbol: 'cart_wheel',
      label: isCompleted ? 'Carroça entregue' : 'Carroça de suprimentos',
    }
  }

  if (variant === 'exit') {
    const isCompleted = status === 'completed'
    const isActive = status === 'lit' || isCompleted
    return {
      status,
      variant,
      baseColor: '#4d4a46',
      metalColor: isActive ? '#d9b15f' : '#585c63',
      flameColor: isCompleted ? '#8ef0b2' : '#ffcf6e',
      emissiveColor: isCompleted ? '#2f8a52' : '#9c6c1f',
      emissiveIntensity: isCompleted ? 0.65 : isActive ? 0.4 : 0.05,
      lightColor: isCompleted ? '#9df2b8' : '#ffca6b',
      lightIntensity: isActive ? 2.1 : 0,
      lightDistance: 3.8,
      hasFlame: isActive,
      pulseSpeed: isActive ? 1.5 : 0,
      symbol: 'exit_arch',
      label: isCompleted ? 'Saída alcançada' : isActive ? 'Saída liberada' : 'Saída selada',
    }
  }

  switch (status) {
    case 'lit':
      return {
        status,
        variant: 'beacon',
        baseColor: '#5a534c',
        metalColor: '#c99748',
        flameColor: '#ff9d3b',
        emissiveColor: '#e66c1a',
        emissiveIntensity: 0.95,
        lightColor: '#ff9e3d',
        lightIntensity: 2.8,
        lightDistance: 4.5,
        hasFlame: true,
        pulseSpeed: 2.4,
        symbol: 'flame_lit',
        label: 'Farol aceso',
      }
    case 'completed':
      return {
        status,
        variant: 'beacon',
        baseColor: '#5c5548',
        metalColor: '#e8c46a',
        flameColor: '#fff0a8',
        emissiveColor: '#c99d36',
        emissiveIntensity: 0.7,
        lightColor: '#ffe08a',
        lightIntensity: 2.2,
        lightDistance: 4.2,
        hasFlame: true,
        pulseSpeed: 1.2,
        symbol: 'crest_completed',
        label: 'Objetivo concluído',
      }
    case 'unlit':
    default:
      return {
        status: 'unlit',
        variant: 'beacon',
        baseColor: '#464341',
        metalColor: '#3b3d42',
        flameColor: '#363230',
        emissiveColor: '#1f1c1b',
        emissiveIntensity: 0.05,
        lightColor: '#ff9e3d',
        lightIntensity: 0,
        lightDistance: 0,
        hasFlame: false,
        pulseSpeed: 0,
        symbol: 'brazier_unlit',
        label: 'Farol apagado',
      }
  }
}

export function mapMissionObjectiveMarkers(
  objective: MissionObjective,
  activeBeaconZones: readonly string[],
  options: { readonly cartZoneId?: string; readonly missionCompleted?: boolean } = {},
): readonly MissionObjectiveMarkerDescriptor[] {
  const activeSet = new Set(activeBeaconZones)
  const completed = options.missionCompleted === true

  switch (objective.kind) {
    case 'beacon_and_exit': {
      const beaconLit = activeSet.has(objective.beaconZoneId)
      return [
        {
          id: `beacon:${objective.beaconZoneId}`,
          zoneId: objective.beaconZoneId,
          variant: 'beacon',
          status: completed ? 'completed' : beaconLit ? 'lit' : 'unlit',
          label: completed ? 'Farol concluído' : beaconLit ? 'Farol aceso' : 'Farol apagado',
        },
        {
          id: `exit:${objective.exitZoneId}`,
          zoneId: objective.exitZoneId,
          variant: 'exit',
          status: completed ? 'completed' : beaconLit ? 'lit' : 'unlit',
          label: completed ? 'Saída alcançada' : beaconLit ? 'Saída liberada' : 'Saída selada',
        },
      ]
    }
    case 'escort_cart': {
      const cartZone = options.cartZoneId ?? objective.originZoneId
      const reachedDestination = completed || cartZone === objective.destinationZoneId
      return [
        {
          id: `cart:${cartZone}`,
          zoneId: cartZone,
          variant: 'cart',
          status: reachedDestination ? 'completed' : 'lit',
          label: reachedDestination ? 'Carroça entregue' : 'Carroça de suprimentos',
        },
        {
          id: `exit:${objective.destinationZoneId}`,
          zoneId: objective.destinationZoneId,
          variant: 'exit',
          status: reachedDestination ? 'completed' : 'lit',
          label: reachedDestination ? 'Destino concluído' : 'Destino da carroça',
        },
      ]
    }
    case 'hold_beacons':
      return objective.beaconZoneIds.map((zoneId, index) => {
        const isLit = activeSet.has(zoneId)
        return {
          id: `beacon:${zoneId}:${index + 1}`,
          zoneId,
          variant: 'beacon' as const,
          status: completed ? 'completed' : isLit ? 'lit' : 'unlit',
          label: completed
            ? `Farol ${index + 1} concluído`
            : isLit
              ? `Farol ${index + 1} aceso`
              : `Farol ${index + 1} apagado`,
        }
      })
  }
}

export function getNoiseTokenVisualState(count: number): NoiseTokenVisualState {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
  let intensityTier: NoiseIntensityTier = 'silent'
  let ringColor = '#5a5650'
  let accentColor = '#9b9182'
  let emissiveIntensity = 0.05

  if (normalized >= 5) {
    intensityTier = 'high'
    ringColor = '#d4503a'
    accentColor = '#ff8b5e'
    emissiveIntensity = 0.55
  } else if (normalized >= 3) {
    intensityTier = 'medium'
    ringColor = '#d98a36'
    accentColor = '#f4be66'
    emissiveIntensity = 0.35
  } else if (normalized >= 1) {
    intensityTier = 'low'
    ringColor = '#b8944f'
    accentColor = '#e3c782'
    emissiveIntensity = 0.2
  }

  return {
    count: normalized,
    visible: normalized > 0,
    badgeText: normalized > 99 ? '99+' : String(normalized),
    intensityTier,
    baseColor: '#2c2520',
    ringColor,
    accentColor,
    emissiveIntensity,
  }
}

export function getSpawnZoneVisualState(
  active: boolean,
  variant: SpawnZoneVariant = 'standard',
): SpawnZoneVisualState {
  if (!active) {
    return {
      active: false,
      variant,
      baseColor: '#363335',
      runeColor: '#5c575c',
      emissiveColor: '#1f1d20',
      emissiveIntensity: 0.04,
      pulseSpeed: 0,
      label: 'Zona de invasão inativa',
    }
  }

  switch (variant) {
    case 'necromancer':
      return {
        active: true,
        variant,
        baseColor: '#2b1e33',
        runeColor: '#b366ff',
        emissiveColor: '#7a2ec9',
        emissiveIntensity: 0.85,
        pulseSpeed: 2.2,
        label: 'Invasão do Necromante',
      }
    case 'breach':
      return {
        active: true,
        variant,
        baseColor: '#351c1a',
        runeColor: '#ff5d47',
        emissiveColor: '#c92b1a',
        emissiveIntensity: 0.9,
        pulseSpeed: 2.6,
        label: 'Fenda de invasão ativa',
      }
    case 'standard':
    default:
      return {
        active: true,
        variant: 'standard',
        baseColor: '#331c1e',
        runeColor: '#d9483b',
        emissiveColor: '#9e231c',
        emissiveIntensity: 0.72,
        pulseSpeed: 1.9,
        label: 'Zona de invasão ativa',
      }
  }
}

/**
 * Classificação determinística dos dados confirmados pelo servidor.
 * Preserva exatamente a ordem e os valores recebidos; nunca sorteia resultados.
 */
export function classifyDiceRolls(
  rolls: readonly number[],
  threshold: number,
  expectedHits?: number,
  effectiveRolls?: readonly number[],
  sides: number = 6,
): DiceRollClassification {
  const safeSides = Number.isInteger(sides) && sides >= 2 ? sides : 6
  const dice: ClassifiedDie[] = rolls.map((value, index) => {
    const effectiveValue =
      effectiveRolls && index < effectiveRolls.length ? effectiveRolls[index] : value
    const isHit = effectiveValue >= threshold
    return {
      index,
      value,
      effectiveValue,
      isHit,
      isMaxFace: value >= safeSides,
      isMinFace: value <= 1,
      outcome: isHit ? 'hit' : 'miss',
    }
  })

  const computedHits = dice.reduce((acc, die) => acc + (die.isHit ? 1 : 0), 0)
  const serverHits = expectedHits ?? computedHits

  return {
    dice,
    threshold,
    sides: safeSides,
    computedHits,
    serverHits,
    hitsMatchServer: computedHits === serverHits,
    totalDice: dice.length,
  }
}

/**
 * Gera uma face intermediária puramente cosmética e determinística durante a animação
 * de giro na bandeja de dados, sem usar Math.random().
 */
export function getDeterministicSpinFace(
  dieIndex: number,
  step: number,
  finalValue: number,
  sides: number = 6,
): number {
  const safeSides = Number.isInteger(sides) && sides >= 2 ? sides : 6
  const offset = Math.abs(Math.floor(dieIndex * 3 + step * 5 + finalValue))
  return (offset % safeSides) + 1
}

/**
 * Formata o estado visual e o resumo da bandeja unificada de dados (combate ou porta),
 * combinando o feedback da animação de rolagem com o resumo de dano, armadura, eliminações e XP.
 */
export function formatDiceTraySummary(
  classification: DiceRollClassification,
  combatSummary?: DiceTrayCombatSummary,
  isRolling: boolean = false,
): DiceTraySummaryView {
  const thresholdLabel = `${classification.threshold}+`
  const hits = classification.serverHits
  const hitsLabel = hits === 1 ? '1 acerto' : `${hits} acertos`

  if (!combatSummary) {
    const succeeded = hits > 0
    return {
      frameVariant: isRolling || succeeded ? 'bronze' : 'crimson',
      showGlow: !isRolling && succeeded,
      thresholdLabel,
      hitsLabel,
      damageLabel: null,
      eliminatedLabel: null,
      xpLabel: null,
      armorBlocked: false,
    }
  }

  const isSuccess = hits > 0 && !combatSummary.armorBlocked
  const damageLabel = combatSummary.armorBlocked
    ? 'Bloqueado por armadura (0 de dano)'
    : `${combatSummary.totalDamage} de dano`

  let eliminatedLabel: string | null = null
  if (combatSummary.eliminatedNames && combatSummary.eliminatedNames.length > 0) {
    eliminatedLabel =
      combatSummary.eliminatedNames.length === 1
        ? `Eliminado: ${combatSummary.eliminatedNames[0]}`
        : `Eliminados (${combatSummary.eliminatedNames.length}): ${combatSummary.eliminatedNames.join(', ')}`
  } else if (combatSummary.eliminatedCount > 0) {
    eliminatedLabel =
      combatSummary.eliminatedCount === 1
        ? '1 eliminado'
        : `${combatSummary.eliminatedCount} eliminados`
  }

  return {
    frameVariant: isRolling || isSuccess ? 'bronze' : 'crimson',
    showGlow: !isRolling && isSuccess,
    thresholdLabel,
    hitsLabel,
    damageLabel,
    eliminatedLabel,
    xpLabel: `+${combatSummary.xpGained} XP`,
    armorBlocked: combatSummary.armorBlocked,
  }
}
