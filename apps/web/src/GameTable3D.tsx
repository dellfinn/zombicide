import { RoomShadows } from './visual/effects/RoomShadows'
import { darkInteriors } from './visual/effects/roomLight'
import { Scenery } from './visual/effects/Scenery'
import { EventEffects, useBoardEffects } from './visual/effects/EventEffects'
import { equippedModels } from './visual/assets/assetRegistry'
import { Atmosphere } from './visual/effects/Atmosphere'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { Menu, Volume2 } from './visual/icons'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BoardRenderer,
  DEFAULT_FLOOR_MANIFEST,
  DEFAULT_GAME_FLOOR_RENDER_MODE,
  DEFAULT_REFERENCE_TEXTURES,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  FLOOR_MANIFEST_PATH,
  buildBoardZonesWorldBounds,
  computeBoardBounds,
  createBoardTilesFromPlacements,
  parseFloorManifest,
  resolveMatchFloorPlan,
  type BoardBounds,
  type FloorRenderMode,
  type FloorTextureManifest,
  type ZoneWorldBounds,
} from './visual/board'
import { CameraController, CameraProvider } from './visual/camera'
import {
  resolveEnemyVariantAsset,
  resolveEntryUrls,
} from './visual/assets'
import {
  BoardToken3D,
  computeEdgeMidpoint,
  DiceTrayOverlay,
  NoiseToken3D,
  DoorMarker3D,
  ObjectiveBeacon3D,
  resolveBoardDoorPlacement,
  SpawnZoneMarker3D,
  TILE_ZONE_REGIONS_BY_FACE,
  type EdgeMidpointResult,
} from './visual/effects'
import {
  EnemyHordeGroup,
  type EnemySelectIntent,
  type EnemyVisualInstance,
} from './visual/enemies'
import {
  ActionBar,
  CharacterSheetPanel,
  CombatResultBanner,
  EventLogPanel,
  GameHudLayout,
  MissionStatusHud,
  ObjectiveTrackerHud,
  PartyTurnRail,
  type CombatResultView,
  type EquippedItemView,
  type HudActionIntent,
  type HudLogEntry,
  type MissionStatusView,
} from './visual/hud'
import { NavigationLayer } from './visual/navigation'
import { SoloOutcomeModal } from './visual/singleplayer'
import {
  DEFAULT_PLAYER_COLORS,
  SURVIVOR_MODEL_PRESETS,
  SurvivorsLayer,
  type SurvivorVisualEntry,
} from './visual/survivors'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  TILE_DEFINITIONS,
  getScenarioSpec,
  type PlayableMatchState,
  type ScenarioNumber,
} from '../../../packages/engine/scenarios'
import {
  SOLO_DIFFICULTY_META,
  createSoloMatch,
  dispatchSoloCommand,
  type SoloCommand,
  type SoloMatchConfig,
  type SoloMatchState,
} from '../../../packages/engine/singleplayer'
import {
  findShortestPath,
  type DoorId,
  type ZoneId,
} from '../../../packages/engine/navigation'
import {
  explainCommandRejection,
  projectBoardView,
  projectCharacterSheet,
  type CharacterSheetViewModel,
} from '../../../packages/engine/view'
import {
  DEFAULT_GAME_SETTINGS,
  dispatchSoloCommandWithAutoEnd,
  shouldAutoEndTurn,
  type GameSettings,
} from './gameSettings'
import styles from './GameApp.module.css'
import hudLayoutStyles from './visual/hud/GameHudLayout.module.css'
import { resolveGameCursor } from './visual/ui/cursor'
import { useGameAudio } from './audio/useGameAudio'
import { createAudioRevisionGate } from './audio/soloEvents'

export interface GameTable3DProps {
  readonly scenarioNumber: ScenarioNumber
  readonly roomCode?: string | null
  readonly playerNames?: readonly string[]
  readonly soloConfig?: SoloMatchConfig | null
  readonly initialSoloState?: SoloMatchState | null
  readonly initialMatch?: PlayableMatchState
  readonly onSoloStateChange?: (state: SoloMatchState) => void
  readonly onRestartSolo?: () => void
  readonly onBackToSoloSetup?: () => void
  readonly onOpenSystemMenu?: () => void
  readonly settings?: GameSettings
  readonly floorRenderMode?: FloorRenderMode
}

interface ActiveDiceRoll {
  readonly id: string
  readonly rolls: readonly number[]
  readonly threshold: number
  readonly hits: number
  readonly subtitle: string
}

const DEFAULT_SOLO_CHARACTER_IDS = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map(char => char.id)
const PRESET_KEYS = Object.keys(SURVIVOR_MODEL_PRESETS)

function wrapInitialMatchAsSoloState(initialMatch: PlayableMatchState): SoloMatchState {
  return {
    mode: 'singleplayer',
    difficulty: 'normal',
    match: initialMatch,
    rngCallsConsumed: 0,
    stats: {
      enemiesEliminated: 0,
      totalXpEarned: 0,
      searchesPerformed: 0,
      doorsOpened: 0,
      roundsCompleted: 0,
    },
    lastCombat: null,
    lastRoundResolution: null,
  }
}

function computeEnemyMovements(
  prevEnemies: PlayableMatchState['enemies'],
  nextEnemies: PlayableMatchState['enemies'],
): Readonly<Record<string, ZoneId>> {
  const prevZoneById = new Map<string, ZoneId>()
  for (const enemy of prevEnemies) {
    if (enemy.health > 0) {
      prevZoneById.set(enemy.id, enemy.zoneId)
    }
  }
  const moves: Record<string, ZoneId> = {}
  for (const enemy of nextEnemies) {
    if (enemy.health <= 0) continue
    const prevZone = prevZoneById.get(enemy.id)
    if (prevZone && prevZone !== enemy.zoneId) {
      moves[enemy.id] = prevZone
    }
  }
  return moves
}

export function GameTable3D({
  scenarioNumber,
  roomCode,
  playerNames,
  soloConfig,
  initialSoloState,
  initialMatch,
  onSoloStateChange,
  onRestartSolo,
  onBackToSoloSetup,
  onOpenSystemMenu,
  settings = DEFAULT_GAME_SETTINGS,
  floorRenderMode = DEFAULT_GAME_FLOOR_RENDER_MODE,
}: GameTable3DProps) {
  const isSinglePlayer = !roomCode

  const [soloState, setSoloState] = useState<SoloMatchState>(() => {
    if (initialSoloState) {
      return initialSoloState
    }
    if (initialMatch) {
      return wrapInitialMatchAsSoloState(initialMatch)
    }
    if (soloConfig) {
      return createSoloMatch(soloConfig)
    }
    const fallbackCount = playerNames && playerNames.length > 0 ? Math.min(6, playerNames.length) : 3
    const fallbackIds = DEFAULT_CHARACTER_CATALOG.slice(0, fallbackCount).map(c => c.id)
    return createSoloMatch({
      scenarioId: scenarioNumber,
      characterIds: fallbackIds.length > 0 ? fallbackIds : DEFAULT_SOLO_CHARACTER_IDS,
      difficulty: 'normal',
      seed: 2026 + scenarioNumber * 97,
    })
  })

  const match = soloState.match
  const audio = useGameAudio(
    match.mission.status,
    match.enemies.filter(enemy => enemy.health > 0).length,
    Object.values(match.characters).some(character => character.health > 0 && character.health <= 1),
    match.enemies.filter(enemy => enemy.health > 0).map(enemy => enemy.typeId),
  )
  const audioRevisionGate = useRef(createAudioRevisionGate())
  const effectiveScenarioNumber = match.scenarioNumber

  useEffect(() => {
    if (isSinglePlayer && onSoloStateChange) {
      onSoloStateChange(soloState)
    }
  }, [isSinglePlayer, onSoloStateChange, soloState])

  const [enemyMovements, setEnemyMovements] = useState<Readonly<Record<string, ZoneId>>>({})
  const [selectedZoneId, setSelectedZoneId] = useState<ZoneId | null>(null)
  const [hoveredZoneId, setHoveredZoneId] = useState<ZoneId | null>(null)
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(
    () => match.participants[0]?.characterId ?? DEFAULT_CHARACTER_CATALOG[0].id,
  )
  const [intentMode, setIntentMode] = useState<'move' | 'attack' | 'door' | null>(null)
  const [feedback, setFeedback] = useState('')
  const [targetedEnemyId, setTargetedEnemyId] = useState<string | null>(null)
  const [isDraggingBoard, setIsDraggingBoard] = useState(false)
  const [combatBanner, setCombatBanner] = useState<CombatResultView | null>(null)
  const [diceRoll, setDiceRoll] = useState<ActiveDiceRoll | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [isLogCollapsed, setIsLogCollapsed] = useState(true)
  const [logs, setLogs] = useState<readonly HudLogEntry[]>(() => [
    {
      id: 'log-init',
      sequence: 1,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      category: 'mission',
      message: isSinglePlayer
        ? `Modo Solo (${SOLO_DIFFICULTY_META[soloState.difficulty].label}) iniciado — ${match.missionDefinition.name} com ${match.participants.length} sobrevivente(s) e ${match.enemies.length} zumbi(s) à espreita.`
        : `Cenário ${effectiveScenarioNumber} iniciado (${match.missionDefinition.name}).`,
      round: match.round,
    },
  ])

  const scenarioSpec = useMemo(
    () => getScenarioSpec(effectiveScenarioNumber),
    [effectiveScenarioNumber],
  )

  const appendLog = useCallback(
    (
      category: HudLogEntry['category'],
      message: string,
      actorName?: string,
      rejectionCode?: string,
      roundOverride?: number,
    ) => {
      setLogs(prev => [
        ...prev,
        {
          id: `log-${prev.length + 1}-${Date.now()}`,
          sequence: prev.length + 1,
          timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          category,
          actorName,
          message,
          rejectionCode,
          round: roundOverride ?? match.round,
        },
      ])
    },
    [match.round],
  )

  const [floorManifest, setFloorManifest] = useState<FloorTextureManifest>(DEFAULT_FLOOR_MANIFEST)

  useEffect(() => {
    let cancelled = false
    const manifestUrl = `${import.meta.env.BASE_URL}${FLOOR_MANIFEST_PATH.replace(/^\//, '')}`
    fetch(manifestUrl)
      .then(res => (res.ok ? res.json() : null))
      .then(raw => {
        if (cancelled || !raw) return
        setFloorManifest(parseFloorManifest(raw))
      })
      .catch(() => {
        // Mantém DEFAULT_FLOOR_MANIFEST como fallback seguro
      })
    return () => {
      cancelled = true
    }
  }, [])

  const boardTiles = useMemo(
    () =>
      createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        DEFAULT_REFERENCE_TEXTURES,
        { tileSize: DEFAULT_TILE_SIZE },
      ),
    [match.board.placements],
  )

  const floorPlan = useMemo(
    () => resolveMatchFloorPlan(match, floorManifest),
    [match.scenarioId, match.board, match.navigation.graph, floorManifest],
  )

  const boardBounds = useMemo<BoardBounds>(
    () => computeBoardBounds(boardTiles, DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS),
    [boardTiles],
  )

  const zoneBoundsById = useMemo(
    () =>
      buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      }),
    [match.board.placements],
  )

  const { cues, finish, showEffects } = useBoardEffects(match, zoneBoundsById)

  const activeParticipant = useMemo(
    () => match.participants.find(p => p.playerId === match.activePlayerId) ?? match.participants[0],
    [match.participants, match.activePlayerId],
  )

  const activeCharacterId = activeParticipant?.characterId ?? selectedCharacterId

  const boardView = useMemo(
    () =>
      projectBoardView({
        navigation: match.navigation,
        activeEntityId: activeCharacterId,
        selectedZoneId,
        mission: match.mission,
        enemies: match.enemies,
      }),
    [match.navigation, match.mission, match.enemies, activeCharacterId, selectedZoneId],
  )

  const sheets = useMemo<readonly CharacterSheetViewModel[]>(() => {
    const livingEnemyZones = new Set(match.enemies.filter(e => e.health > 0).map(e => e.zoneId))
    const hasAnyLivingEnemy = livingEnemyZones.size > 0
    return match.participants.map(participant => {
      const charState = match.characters[participant.characterId]
      const charDef = match.characterDefinitions[participant.characterId]
      const inventory = match.inventories[participant.characterId]
      const isTurn =
        participant.playerId === match.activePlayerId && match.mission.status === 'in_progress'
      return projectCharacterSheet({
        definition: charDef,
        state: charState,
        inventory,
        itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
        activePlayerId: match.mission.status === 'in_progress' ? match.activePlayerId : 'closed:match',
        hasAccessibleMoves: isTurn && boardView.accessibleDestinationIds.length > 0,
        hasAdjacentClosedDoor:
          isTurn && Object.values(match.navigation.graph.doors).some(d =>
            d.state === 'closed' && d.zones.includes(match.navigation.entities[participant.characterId]?.zoneId)),
        hasValidAttackTarget: isTurn && hasAnyLivingEnemy,
        canSearchDeck: isTurn && match.equipmentDeck.drawPile.length > 0,
      })
    })
  }, [match, boardView.accessibleDestinationIds.length])

  const selectedSheet = useMemo(
    () => sheets.find(s => s.characterId === activeCharacterId) ?? sheets[0] ?? null,
    [sheets, activeCharacterId],
  )

  const survivorEntries = useMemo<readonly SurvivorVisualEntry[]>(() => {
    return match.participants.map((participant, idx) => {
      const charState = match.characters[participant.characterId]
      const charDef = match.characterDefinitions[participant.characterId]
      const inventory = match.inventories[participant.characterId]
      const entity = match.navigation.entities[participant.characterId]
      const presetKey = PRESET_KEYS[idx % PRESET_KEYS.length]
      const preset = SURVIVOR_MODEL_PRESETS[participant.characterId] ?? SURVIVOR_MODEL_PRESETS[presetKey]
      return {
        state: {
          entityId: participant.characterId,
          name: charDef?.name ?? participant.displayName,
          controllerId: participant.playerId,
          zoneId: entity?.zoneId ?? scenarioSpec.startZoneId,
          playerColor: DEFAULT_PLAYER_COLORS[idx % DEFAULT_PLAYER_COLORS.length],
          health: charState.health,
          maxHealth: charState.maxHealth,
          actionsRemaining: charState.actionsRemaining,
          maxActions: charDef?.baseActionsPerTurn ?? 3,
          dangerLevel: charState.dangerLevel,
          isActiveTurn: participant.playerId === match.activePlayerId,
          isSelected: participant.characterId === selectedCharacterId,
          isDefeated: charState.health <= 0,
          equippedHandItemIds: equippedModels(inventory),
        },
        model: preset,
      }
    })
  }, [match, scenarioSpec.startZoneId, selectedCharacterId])

  const matchSeed = roomCode ?? `solo-${effectiveScenarioNumber}`

  const enemyInstances = useMemo<readonly EnemyVisualInstance[]>(() => {
    return match.enemies
      .filter(enemy => enemy.health > 0)
      .map(enemy => {
        const variantAsset = resolveEnemyVariantAsset(enemy.typeId, enemy.id, matchSeed)
        const urls = variantAsset ? resolveEntryUrls(variantAsset) : undefined
        const from = zoneBoundsById[enemyMovements[enemy.id]]?.center
        const to = zoneBoundsById[enemy.zoneId]?.center
        const dx = from && to ? to[0] - from[0] : 0
        const dz = from && to ? to[2] - from[2] : 0
        const moved = Math.hypot(dx, dz) > 0.001
        return {
          id: enemy.id,
          typeId: enemy.typeId,
          zoneId: enemy.zoneId,
          health: enemy.health,
          maxHealth: match.enemyDefinitions[enemy.typeId]?.maxHealth ?? enemy.health,
          visualState: targetedEnemyId === enemy.id ? 'targeted' : 'idle',
          isTargeted: targetedEnemyId === enemy.id,
          variantId: variantAsset?.id,
          modelUrl: urls?.modelUrl,
          animationUrl: urls?.animationUrl,
          facingRadians: moved ? Math.atan2(dx, dz) : initialMatch ? Math.PI / 5 : undefined,
          transition: moved && from
            ? {
              state: 'moving',
              eventKey: match.round,
              fromPosition: from,
              durationSec: enemy.typeId === 'runner' ? 0.55 : 0.9,
            }
            : undefined,
        }
      })
  }, [
    match.enemies,
    match.enemyDefinitions,
    match.round,
    matchSeed,
    targetedEnemyId,
    enemyMovements,
    zoneBoundsById,
    initialMatch,
  ])

  const pathPreview = useMemo(() => {
    if (!hoveredZoneId || !activeCharacterId) return null
    const originZone = match.navigation.entities[activeCharacterId]?.zoneId
    if (!originZone || originZone === hoveredZoneId) return null
    return findShortestPath(match.navigation.graph, originZone, hoveredZoneId)
  }, [hoveredZoneId, activeCharacterId, match.navigation])

  const activeZoneId = match.navigation.entities[activeCharacterId]?.zoneId ?? null

  const navigationThemeOverrides = useMemo(
    () => ({
      opacity: {
        zoneFill: 0,
        zoneFillHover: 0.08,
        zoneFillSelected: 0.04,
        pattern: 0.2,
        border: 0.56,
        path: 0.82,
        los: 0.8,
      },
      showAccessibilityPatterns: false,
    }),
    [],
  )

  const doorPlacements = useMemo(() => {
    const list: Array<{
      doorId: DoorId
      state: 'open' | 'closed' | 'locked'
      fromZoneId: ZoneId
      toZoneId: ZoneId
      fromZone: ZoneWorldBounds
      toZone: ZoneWorldBounds
      placement: EdgeMidpointResult
    }> = []
    for (const door of Object.values(match.navigation.graph.doors)) {
      const conn = Object.values(match.navigation.graph.connections).find(c => c.doorId === door.id)
      if (!conn) continue
      const fromBounds = zoneBoundsById[conn.from]
      const toBounds = zoneBoundsById[conn.to]
      if (!fromBounds || !toBounds) continue
      const state: 'open' | 'closed' | 'locked' =
        door.state === 'open' ? 'open' : door.state === 'locked' ? 'locked' : 'closed'
      const placement =
        resolveBoardDoorPlacement(door.id, boardTiles, DEFAULT_TILE_SIZE) ??
        computeEdgeMidpoint(fromBounds, toBounds, 0)
      list.push({
        doorId: door.id,
        state,
        fromZoneId: conn.from,
        toZoneId: conn.to,
        fromZone: fromBounds,
        toZone: toBounds,
        placement,
      })
    }
    return list
  }, [match.navigation.graph, zoneBoundsById, boardTiles])

  useEffect(() => {
    if (!shouldAutoEndTurn(soloState.match, settings)) return
    const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId
    const autoEndResult = dispatchSoloCommand(soloState, { type: 'end_turn' })
    if (!autoEndResult.ok) return
    for (const event of audioRevisionGate.current(soloState.match, { type: 'end_turn' }, autoEndResult)) audio.emit(event)
    const moves = computeEnemyMovements(soloState.match.enemies, autoEndResult.state.match.enemies)
    if (Object.keys(moves).length > 0) {
      setEnemyMovements(moves)
    }
    setSoloState(autoEndResult.state)
    const nextActive = autoEndResult.state.match.participants.find(
      p => p.playerId === autoEndResult.state.match.activePlayerId,
    )
    if (nextActive) {
      setSelectedCharacterId(nextActive.characterId)
    }
    appendLog(
      'system',
      `Ações esgotadas — turno encerrado automaticamente. ${autoEndResult.message}`,
      actorName,
      undefined,
      autoEndResult.state.match.round,
    )
  }, [soloState, settings, match.characterDefinitions, activeCharacterId, appendLog, audio.emit, showEffects])

  const executeCommand = useCallback(
    (command: SoloCommand) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId
      const { result, autoEndResult, finalState } = dispatchSoloCommandWithAutoEnd(
        soloState,
        command,
        settings,
      )

      setIntentMode(null)
      setDiceRoll(null)
      setCombatBanner(null)
      if (!result.ok) {
        setFeedback(result.message)
        const msg = result.errorCode
          ? explainCommandRejection(result.errorCode, result.message)
          : result.message
        appendLog('rejection', msg, actorName, result.errorCode)
        return
      }

      for (const event of audioRevisionGate.current(soloState.match, command, result)) audio.emit(event)
      if (autoEndResult) {
        for (const event of audioRevisionGate.current(result.state.match, { type: 'end_turn' }, autoEndResult)) audio.emit(event)
      }
      const moves = computeEnemyMovements(soloState.match.enemies, finalState.match.enemies)
      if (Object.keys(moves).length > 0) {
        setEnemyMovements(moves)
      }
      setSoloState(finalState)
      const changedRound = finalState.lastRoundResolution !== soloState.lastRoundResolution
      const attacks = changedRound ? finalState.lastRoundResolution?.enemyAttacks ?? [] : []
      const damage = new Map<string, number>()
      for (const hit of attacks) {
        damage.set(hit.targetSurvivorId, (damage.get(hit.targetSurvivorId) ?? 0) + hit.damageApplied)
      }
      const report = [...damage].map(([id, points]) =>
        `${match.characterDefinitions[id]?.name ?? id} −${points} PV`).join(' • ')
      setFeedback(report ? `Ataque da horda • ${report}` : result.message)
      if (finalState.match.activePlayerId !== soloState.match.activePlayerId || changedRound) {
        setTargetedEnemyId(null)
      }
      const attempt = result.doorAttempt
      if (attempt?.rolls.length) {
        setDiceRoll({
          id: `door-${result.state.match.revision}`,
          rolls: attempt.rolls, threshold: attempt.accuracy, hits: attempt.hits,
          subtitle: `${actorName} • ${attempt.weaponName} • Porta ${attempt.opened ? 'aberta' : 'fechada'}`,
        })
      }

      if (command.type === 'move') {
        setSelectedZoneId(command.targetZoneId)
        appendLog('action', result.message, actorName, undefined, result.state.match.round)
      } else if (command.type === 'attack' && result.combat) {
        const c = result.combat
        setDiceRoll({
          id: c.attackId,
          rolls: c.rolls,
          threshold: c.accuracy,
          hits: c.hits,
          subtitle: `${c.attackerName} (${c.weaponName}) → ${c.targetName}`,
        })
        setCombatBanner({
          attackId: c.attackId,
          attackerId: c.attackerId,
          attackerName: c.attackerName,
          weaponName: c.weaponName,
          targetName: c.targetName,
          rolls: c.rolls,
          accuracy: c.accuracy,
          hits: c.hits,
          totalDamage: c.totalDamage,
          eliminatedEnemies: c.enemyDefeated
            ? [{ id: c.targetEnemyId, name: c.targetName }]
            : [],
          xpGained: c.xpGained,
        })
        if (c.enemyDefeated && targetedEnemyId === c.targetEnemyId) {
          setTargetedEnemyId(null)
        }
        appendLog('combat', result.message, actorName, undefined, result.state.match.round)
      } else if (command.type === 'end_turn') {
        const nextActive = finalState.match.participants.find(
          p => p.playerId === finalState.match.activePlayerId,
        )
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId)
        }
        appendLog('system', result.message, actorName, undefined, finalState.match.round)
        return
      } else if (command.type === 'interact') {
        appendLog('mission', result.message, actorName, undefined, result.state.match.round)
      } else {
        appendLog('action', result.message, actorName, undefined, result.state.match.round)
      }

      if (autoEndResult) {
        const nextActive = finalState.match.participants.find(
          p => p.playerId === finalState.match.activePlayerId,
        )
        if (nextActive) {
          setSelectedCharacterId(nextActive.characterId)
        }
        appendLog(
          'system',
          `Ações esgotadas — turno encerrado automaticamente. ${autoEndResult.message}`,
          actorName,
          undefined,
          finalState.match.round,
        )
      }
    },
    [soloState, settings, match.characterDefinitions, activeCharacterId, targetedEnemyId, appendLog, audio.emit, showEffects],
  )

  const handleRequestMove = useCallback(
    (targetZoneId: ZoneId) => {
      if (intentMode === 'move') executeCommand({ type: 'move', targetZoneId })
    },
    [executeCommand, intentMode],
  )

  const handleRequestOpenDoor = useCallback(
    (doorId: DoorId) => {
      executeCommand({ type: 'open_door', doorId })
    },
    [executeCommand],
  )

  const handleSelectItem = useCallback(
    (characterId: string, item: EquippedItemView) => {
      if (characterId !== activeCharacterId) return
      const inv = match.inventories[characterId]
      if (!inv) return
      const isInBackpack = inv.backpack.some(i => i.instanceId === item.instanceId)
      if (isInBackpack) {
        const targetSlot = item.category === 'armor' ? 'armor' : 'hands'
        executeCommand({ type: 'equip', instanceId: item.instanceId, targetSlot })
      } else {
        executeCommand({ type: 'unequip', instanceId: item.instanceId })
      }
    },
    [activeCharacterId, match.inventories, executeCommand],
  )

  const handleHudAction = useCallback(
    (intent: HudActionIntent) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId
      if (match.mission.status !== 'in_progress') return

      if (intent.type === 'move') {
        setIntentMode(intentMode === 'move' ? null : 'move')
        setFeedback('')
        setTargetedEnemyId(null)
        return
      }

      if (intent.type === 'open_door') {
        const doors = doorPlacements.filter(d => d.state === 'closed' &&
          (d.fromZoneId === activeZoneId || d.toZoneId === activeZoneId))
        if (doors.length === 1) executeCommand({ type: 'open_door', doorId: doors[0].doorId })
        else if (doors.length > 1) setIntentMode('door')
        else setFeedback('Aproxime-se de uma porta fechada.')
        return
      }

      if (intent.type === 'search') {
        executeCommand({ type: 'search', preferSlot: 'backpack' })
        return
      }

      if (intent.type === 'equip') {
        const inv = match.inventories[activeCharacterId]
        const firstBackpack = inv?.backpack[0]
        if (firstBackpack) {
          const def = DEFAULT_ITEM_DEFINITIONS[firstBackpack.definitionId]
          executeCommand({
            type: 'equip',
            instanceId: firstBackpack.instanceId,
            targetSlot: def?.equippableInArmorSlot ? 'armor' : 'hands',
          })
        } else {
          appendLog('rejection', 'Nenhum item na mochila para equipar.', actorName)
        }
        return
      }

      if (intent.type === 'attack') {
        if (targetedEnemyId) executeCommand({ type: 'attack', targetEnemyId: targetedEnemyId })
        else {
          setIntentMode(intentMode === 'attack' ? null : 'attack')
          setFeedback('')
        }
        return
      }

      if (intent.type === 'interact') {
        executeCommand({ type: 'interact' })
        return
      }

      if (intent.type === 'end_turn') {
        executeCommand({ type: 'end_turn' })
      }
    },
    [
      match.characterDefinitions,
      match.mission.status,
      match.inventories,
      activeCharacterId,
      activeZoneId,
      intentMode,
      doorPlacements,
      targetedEnemyId,
      executeCommand,
      appendLog,
    ],
  )

  const missionStatusView = useMemo<MissionStatusView>(
    () => ({
      missionId: match.missionDefinition.id,
      missionName: roomCode
        ? `${match.missionDefinition.name} · Sala ${roomCode}`
        : `${match.missionDefinition.name} · Solo (${SOLO_DIFFICULTY_META[soloState.difficulty].label})`,
      round: match.round,
      phase: match.mission.status === 'in_progress' ? 'players' : 'ended',
      activePlayerId: match.activePlayerId,
      activePlayerName: activeParticipant?.displayName ?? match.activePlayerId,
      status: match.mission.status,
      objective: match.missionDefinition.objective,
      activeBeaconZones: match.mission.activeBeaconZones,
      litZones: match.mission.litZones,
      pressureLevel: match.pressure.level,
      outcomeReason: match.mission.outcomeReason,
    }),
    [match, activeParticipant, roomCode, soloState.difficulty],
  )

  const canvasCursor = resolveGameCursor({
    isDraggingBoard,
    hasTargetedEnemy: targetedEnemyId !== null,
  })

  return (
    <div className={styles.stage}>
      <div
        className={styles.canvasHost}
        data-cursor={canvasCursor}
        onPointerDown={() => setIsDraggingBoard(true)}
        onPointerUp={() => setIsDraggingBoard(false)}
        onPointerCancel={() => setIsDraggingBoard(false)}
        onPointerLeave={() => setIsDraggingBoard(false)}
      >
        <CameraProvider>
          <Canvas
            frameloop="demand"
            orthographic
            shadows
            dpr={[1, 2]}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.96 }}
            camera={{ position: [8, 22, 16], near: 0.1, far: 150 }}
          >
            <color attach="background" args={['#110e0c']} />
            <CameraController boardBounds={boardBounds} config={{ defaultPolarAngle: .83, defaultAzimuthAngle: -.49, fitPadding: 1.29 }} />
            <Atmosphere bounds={boardBounds} />
            <BoardRenderer
              tiles={boardTiles}
              renderMode={floorRenderMode}
              floorPlan={floorPlan}
              floorManifest={floorManifest}
              lighting={{ preset: 'twilight' }}
              showTableFrame
            >
              <Scenery tiles={boardTiles} tileSize={DEFAULT_TILE_SIZE} />
              <RoomShadows tiles={boardTiles} dark={darkInteriors(match)} tileSize={DEFAULT_TILE_SIZE} />
              {cues.map(cue => <EventEffects key={cue.id} cue={cue} finish={finish} />)}
              {doorPlacements.slice(0, 4).map(door => (
                <pointLight key={door.doorId}
                  position={[door.placement.position[0], 1.05, door.placement.position[2]]}
                  color="#ff9e50" intensity={door.state === 'open' ? 3.3 : 1.9} distance={2.8} />
              ))}
              <NavigationLayer
                boardView={boardView}
                zoneBounds={zoneBoundsById}
                hoveredZoneId={hoveredZoneId}
                selectedEntityId={activeCharacterId}
                pathPreview={pathPreview}
                showDoorOverlays={false}
                themeOverrides={navigationThemeOverrides}
                onHoverZone={setHoveredZoneId}
                onSelectZone={zone => {
                  setSelectedZoneId(zone)
                  if (intentMode === 'move') return
                  const target = match.enemies.find(e => e.health > 0 && e.zoneId === zone)
                  if (intentMode === 'attack' && target) {
                    executeCommand({ type: 'attack', targetEnemyId: target.id })
                  } else setTargetedEnemyId(target?.id ?? null)
                }}
                onRequestMove={handleRequestMove}
                onRequestOpenDoor={handleRequestOpenDoor}
              />

              <SurvivorsLayer
                survivors={survivorEntries}
                zoneBoundsById={zoneBoundsById}
                onSelect={(entityId, zoneId) => {
                  setSelectedCharacterId(entityId)
                  setSelectedZoneId(zoneId)
                }}
              />

              <EnemyHordeGroup
                enemies={enemyInstances}
                zoneBoundsById={zoneBoundsById}
                definitions={match.enemyDefinitions}
                targetedEnemyIds={targetedEnemyId ? [targetedEnemyId] : []}
                onSelectEnemy={(intent: EnemySelectIntent) => {
                  if (intentMode === 'attack') {
                    executeCommand({ type: 'attack', targetEnemyId: intent.enemyId })
                  } else {
                    setIntentMode(null)
                    setTargetedEnemyId(intent.enemyId)
                    setFeedback('Alvo selecionado • use Atacar para rolar os dados.')
                  }
                  setSelectedZoneId(intent.zoneId)
                }}
              />

              {Object.entries(soloState.noiseByZone ?? {}).map(([id, count]) =>
                zoneBoundsById[id] && <NoiseToken3D key={id} zone={zoneBoundsById[id]} count={count} />
              )}

              {doorPlacements.map(door => {
                const isAdjacentClosed =
                  door.state === 'closed' &&
                  activeZoneId !== null &&
                  (door.fromZoneId === activeZoneId || door.toZoneId === activeZoneId)
                return (
                  <DoorMarker3D
                    key={door.doorId}
                    doorId={door.doorId}
                    state={door.state}
                    fromZone={door.fromZone}
                    toZone={door.toZone}
                    placementOverride={door.placement}
                    tileSize={DEFAULT_TILE_SIZE}
                    highlighted={isAdjacentClosed}
                    onOpenDoorIntent={intent => handleRequestOpenDoor(intent.doorId)}
                  />
                )
              })}

              {match.beaconZones.map(zoneId => {
                const bounds = zoneBoundsById[zoneId]
                if (!bounds) return null
                const isLit = match.mission.activeBeaconZones.includes(zoneId)
                return (
                  <ObjectiveBeacon3D
                    key={`beacon-${zoneId}`}
                    id={`beacon-${zoneId}`}
                    zone={bounds}
                    status={isLit ? 'lit' : 'unlit'}
                    variant="beacon"
                  />
                )
              })}

              {match.necromancerSpawnZones?.map(zoneId => {
                const bounds = zoneBoundsById[zoneId]
                if (!bounds) return null
                return (
                  <SpawnZoneMarker3D
                    key={`necromancer-spawn-${zoneId}`}
                    id={`necromancer-spawn-${zoneId}`}
                    zone={bounds}
                    active
                    variant="necromancer"
                    tileSize={DEFAULT_TILE_SIZE}
                    slot="center"
                  />
                )
              })}

              {match.spawnZones.map(zoneId => {
                const bounds = zoneBoundsById[zoneId]
                if (!bounds) return null
                return (
                  <SpawnZoneMarker3D
                    key={`spawn-${zoneId}`}
                    id={`spawn-${zoneId}`}
                    zone={bounds}
                    matchSeed={matchSeed}
                    tileSize={DEFAULT_TILE_SIZE}
                    active
                  />
                )
              })}

              {match.missionDefinition.objective.kind === 'beacon_and_exit' &&
                zoneBoundsById[match.missionDefinition.objective.exitZoneId] && (
                  <ObjectiveBeacon3D
                    id={`exit-${match.missionDefinition.objective.exitZoneId}`}
                    zone={zoneBoundsById[match.missionDefinition.objective.exitZoneId]}
                    status={match.mission.activeBeaconZones.length > 0 ? 'lit' : 'unlit'}
                    variant="exit"
                    slot="southeast"
                  />
                )}

              {match.participants[0] &&
                zoneBoundsById[
                match.navigation.entities[match.participants[0].characterId]?.zoneId ?? ''
                ] && (
                  <BoardToken3D
                    id={`first-player-${match.participants[0].characterId}`}
                    kind="primeiro-jogador"
                    zone={
                      zoneBoundsById[
                      match.navigation.entities[match.participants[0].characterId]!.zoneId
                      ]
                    }
                    slot="east"
                  />
                )}
            </BoardRenderer>
          </Canvas>
        </CameraProvider>
      </div>

      <GameHudLayout
        topLeftSlot={
          <>
            {onOpenSystemMenu ? (
              <button
                type="button"
                className={styles.menuTriggerBtn}
                onClick={onOpenSystemMenu}
                aria-label="Abrir menu da mesa"
                title="Menu da Mesa (Cenário, Solo/Multi, 3D/2D, Configurações)"
              >
                <Menu size={16} aria-hidden="true" />
              </button>
            ) : null}
            <div className={hudLayoutStyles.topLeftAudioGroup}>
              <button
                type="button"
                className={`${hudLayoutStyles.topLeftAudioBtn} ${audio.enabled ? hudLayoutStyles.topLeftAudioBtnActive : ''
                  }`}
                onClick={audio.toggle}
                aria-pressed={audio.enabled}
                aria-label={audio.enabled ? 'Silenciar áudio' : 'Ativar áudio'}
                title={audio.enabled ? 'Silenciar áudio' : 'Ativar áudio'}
              >
                <Volume2 size={15} aria-hidden="true" />
                {!audio.enabled ? (
                  <span className={hudLayoutStyles.topLeftAudioMutedSlash} aria-hidden="true" />
                ) : null}
              </button>
              {audio.enabled || audio.error ? (
                <div className={hudLayoutStyles.topLeftAudioTray}>
                  <input
                    aria-label="Volume do áudio"
                    className={hudLayoutStyles.topLeftAudioSlider}
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={audio.volume}
                    onChange={event => audio.changeVolume(Number(event.target.value))}
                  />
                  <a
                    className={hudLayoutStyles.topLeftAudioCredits}
                    href={`${import.meta.env.BASE_URL}audio/credits.txt`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Créditos
                  </a>
                  {audio.error ? (
                    <span className={hudLayoutStyles.topLeftAudioError} role="alert">
                      {audio.error}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        }
        topSlot={
          <MissionStatusHud
            mission={missionStatusView}
            sheets={sheets}
            selectedCharacterId={selectedCharacterId}
            onSelectCharacter={setSelectedCharacterId}
          />
        }
        leftSlot={
          <PartyTurnRail
            sheets={sheets}
            selectedCharacterId={selectedCharacterId}
            onSelectCharacter={setSelectedCharacterId}
          />
        }
        bannerSlot={
          combatBanner ? (
            <CombatResultBanner
              result={combatBanner}
              onDismiss={() => setCombatBanner(null)}
            />
          ) : null
        }
        rightSlot={
          <>
            <ObjectiveTrackerHud
              mission={missionStatusView}
              isSheetOpen={isSheetOpen}
              onToggleSheet={() => setIsSheetOpen(prev => !prev)}
            />
            {isSheetOpen ? (
              <CharacterSheetPanel
                sheets={sheets}
                selectedCharacterId={selectedCharacterId}
                onSelectCharacter={setSelectedCharacterId}
                onSelectItem={handleSelectItem}
                isOpen={isSheetOpen}
                onToggleOpen={setIsSheetOpen}
                hideSwitcher
              />
            ) : null}
          </>
        }
        logSlot={
          <EventLogPanel
            entries={logs}
            isCollapsed={isLogCollapsed}
            onToggleCollapse={setIsLogCollapsed}
            explainRejection={explainCommandRejection}
          />
        }
        bottomSlot={
          <ActionBar
            sheet={selectedSheet}
            onIntent={handleHudAction}
            onSelectItem={handleSelectItem}
            extraAvailability={{
              canInteract: match.beaconZones.includes(
                match.navigation.entities[activeCharacterId]?.zoneId ?? '',
              ),
              interactLabel: 'Acender Farol',
            }}
          />
        }
      />

      {isSinglePlayer && match.mission.status === 'in_progress' && (
        <div className={styles.turnNotice} role="status">
          <strong>Vez de {match.characterDefinitions[activeCharacterId]?.name} · {match.characters[activeCharacterId].actionsRemaining} {match.characters[activeCharacterId].actionsRemaining === 1 ? 'ação' : 'ações'}</strong>
          <span>{intentMode === 'move' ? 'Selecione uma zona iluminada para mover.'
            : intentMode === 'attack' ? 'Selecione o zumbi que deseja atacar.'
            : intentMode === 'door' ? 'Selecione a porta que deseja abrir.' : feedback}</span>
        </div>
      )}

      {diceRoll ? (
        <div className={styles.diceDock}>
          <DiceTrayOverlay
            rollId={diceRoll.id}
            title={diceRoll.id.startsWith("door-") ? "Abrir porta" : "Rolagem de combate"}
            rolls={diceRoll.rolls}
            threshold={diceRoll.threshold}
            hits={diceRoll.hits}
            subtitle={diceRoll.subtitle}
            onClose={() => setDiceRoll(null)}
          />
        </div>
      ) : null}

      {isSinglePlayer &&
        (match.mission.status === 'victory' || match.mission.status === 'defeat') &&
        onRestartSolo &&
        onBackToSoloSetup ? (
        <SoloOutcomeModal
          status={match.mission.status}
          missionName={match.missionDefinition.name}
          reason={match.mission.outcomeReason}
          round={match.round}
          stats={soloState.stats}
          onRestart={onRestartSolo}
          onBackToSetup={onBackToSoloSetup}
        />
      ) : null}
    </div>
  )
}
