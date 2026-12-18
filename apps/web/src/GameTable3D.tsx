import { Canvas } from '@react-three/fiber'
import { useCallback, useMemo, useState } from 'react'
import {
  BoardRenderer,
  DEFAULT_REFERENCE_TEXTURES,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  buildBoardZonesWorldBounds,
  computeBoardBounds,
  createBoardTilesFromPlacements,
  type BoardBounds,
  type ZoneWorldBounds,
} from './visual/board'
import { CameraController, CameraProvider } from './visual/camera'
import {
  DiceTrayOverlay,
  DoorMarker3D,
  ObjectiveBeacon3D,
  SpawnZoneMarker3D,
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
  type CombatResultView,
  type HudActionIntent,
  type HudLogEntry,
  type MissionStatusView,
} from './visual/hud'
import { NavigationLayer } from './visual/navigation'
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
  createPlayableMatch,
  getScenarioSpec,
  type ScenarioNumber,
} from '../../../packages/engine/scenarios'
import {
  findShortestPath,
  moveEntity,
  openDoor,
  type DoorId,
  type ZoneId,
} from '../../../packages/engine/navigation'
import {
  explainCommandRejection,
  projectBoardView,
  projectCharacterSheet,
  type CharacterSheetViewModel,
} from '../../../packages/engine/view'
import { activateHorde } from '../../../packages/engine/enemies'
import { applyMissionCommand } from '../../../packages/engine/missions'
import styles from './GameApp.module.css'

export interface GameTable3DProps {
  readonly scenarioNumber: ScenarioNumber
  readonly roomCode?: string | null
  readonly playerNames?: readonly string[]
}

interface ActiveDiceRoll {
  readonly id: string
  readonly rolls: readonly number[]
  readonly threshold: number
  readonly hits: number
  readonly subtitle: string
}

const DEFAULT_PARTICIPANTS = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map((char, idx) => ({
  playerId: `p${idx + 1}`,
  characterId: char.id,
  displayName: char.name,
}))

const PRESET_KEYS = Object.keys(SURVIVOR_MODEL_PRESETS)

function nextSeededD6(seed: number): { value: number; nextSeed: number } {
  const nextSeed = (seed * 1664525 + 1013904223) >>> 0
  return { value: (nextSeed % 6) + 1, nextSeed }
}

export function GameTable3D({ scenarioNumber, roomCode, playerNames }: GameTable3DProps) {
  const participants = useMemo(() => {
    if (!playerNames || playerNames.length === 0) return DEFAULT_PARTICIPANTS
    return playerNames.slice(0, 4).map((name, idx) => ({
      playerId: `p${idx + 1}`,
      characterId: DEFAULT_PARTICIPANTS[idx % DEFAULT_PARTICIPANTS.length].characterId,
      displayName: name || DEFAULT_PARTICIPANTS[idx % DEFAULT_PARTICIPANTS.length].displayName,
    }))
  }, [playerNames])

  const [match, setMatch] = useState(() =>
    createPlayableMatch({
      scenarioId: scenarioNumber,
      seed: 2026 + scenarioNumber * 97,
      participants,
    }),
  )
  const [rngSeed, setRngSeed] = useState(918273 + scenarioNumber * 31)
  const [selectedZoneId, setSelectedZoneId] = useState<ZoneId | null>(null)
  const [hoveredZoneId, setHoveredZoneId] = useState<ZoneId | null>(null)
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(
    () => match.participants[0]?.characterId ?? DEFAULT_CHARACTER_CATALOG[0].id,
  )
  const [targetedEnemyId, setTargetedEnemyId] = useState<string | null>(null)
  const [combatBanner, setCombatBanner] = useState<CombatResultView | null>(null)
  const [diceRoll, setDiceRoll] = useState<ActiveDiceRoll | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(true)
  const [isLogCollapsed, setIsLogCollapsed] = useState(false)
  const [logs, setLogs] = useState<readonly HudLogEntry[]>(() => [
    {
      id: 'log-init',
      sequence: 1,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      category: 'mission',
      message: `Cenário ${scenarioNumber} iniciado (${match.missionDefinition.name}). Clique em uma zona verde para mover ou use a barra de ações.`,
      round: 1,
    },
  ])

  const scenarioSpec = useMemo(() => getScenarioSpec(scenarioNumber), [scenarioNumber])

  const appendLog = useCallback(
    (category: HudLogEntry['category'], message: string, actorName?: string, rejectionCode?: string) => {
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
          round: match.round,
        },
      ])
    },
    [match.round],
  )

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

  const boardBounds = useMemo<BoardBounds>(
    () => computeBoardBounds(boardTiles, DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS),
    [boardTiles],
  )

  const zoneBoundsById = useMemo(
    () =>
      buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
      }),
    [match.board.placements],
  )

  const activeParticipant = useMemo(
    () => match.participants.find(p => p.playerId === match.activePlayerId) ?? match.participants[0],
    [match.participants, match.activePlayerId],
  )

  const activeCharacterId = activeParticipant?.characterId ?? selectedCharacterId
  const activeCharacter = match.characters[activeCharacterId]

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
        activePlayerId: match.mission.status === 'in_progress' ? match.activePlayerId : undefined,
        hasAccessibleMoves: isTurn && boardView.accessibleDestinationIds.length > 0,
        hasAdjacentClosedDoor: isTurn && Object.values(match.navigation.graph.doors).some(d => d.state === 'closed'),
        hasValidAttackTarget: isTurn && hasAnyLivingEnemy,
        canSearchDeck: isTurn && match.equipmentDeck.drawPile.length > 0,
      })
    })
  }, [match, boardView.accessibleDestinationIds.length])

  const selectedSheet = useMemo(
    () => sheets.find(s => s.characterId === selectedCharacterId) ?? sheets[0] ?? null,
    [sheets, selectedCharacterId],
  )

  const survivorEntries = useMemo<readonly SurvivorVisualEntry[]>(() => {
    return match.participants.map((participant, idx) => {
      const charState = match.characters[participant.characterId]
      const charDef = match.characterDefinitions[participant.characterId]
      const entity = match.navigation.entities[participant.characterId]
      const preset =
        SURVIVOR_MODEL_PRESETS[participant.characterId] ??
        SURVIVOR_MODEL_PRESETS[PRESET_KEYS[idx % PRESET_KEYS.length]]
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
        },
        model: preset,
      }
    })
  }, [match, scenarioSpec.startZoneId, selectedCharacterId])

  const enemyInstances = useMemo<readonly EnemyVisualInstance[]>(() => {
    return match.enemies
      .filter(enemy => enemy.health > 0)
      .map(enemy => ({
        id: enemy.id,
        typeId: enemy.typeId,
        zoneId: enemy.zoneId,
        health: enemy.health,
        maxHealth: match.enemyDefinitions[enemy.typeId]?.maxHealth ?? enemy.health,
        visualState: targetedEnemyId === enemy.id ? 'targeted' : 'idle',
        isTargeted: targetedEnemyId === enemy.id,
      }))
  }, [match.enemies, match.enemyDefinitions, targetedEnemyId])

  const pathPreview = useMemo(() => {
    if (!hoveredZoneId || !activeCharacterId) return null
    const originZone = match.navigation.entities[activeCharacterId]?.zoneId
    if (!originZone || originZone === hoveredZoneId) return null
    return findShortestPath(match.navigation.graph, originZone, hoveredZoneId)
  }, [hoveredZoneId, activeCharacterId, match.navigation])

  const doorPlacements = useMemo(() => {
    const list: Array<{
      doorId: DoorId
      state: 'open' | 'closed' | 'locked'
      fromZone: ZoneWorldBounds
      toZone: ZoneWorldBounds
    }> = []
    for (const door of Object.values(match.navigation.graph.doors)) {
      const conn = Object.values(match.navigation.graph.connections).find(c => c.doorId === door.id)
      if (!conn) continue
      const fromBounds = zoneBoundsById[conn.from]
      const toBounds = zoneBoundsById[conn.to]
      if (!fromBounds || !toBounds) continue
      const state: 'open' | 'closed' | 'locked' =
        door.state === 'open' ? 'open' : door.state === 'locked' ? 'locked' : 'closed'
      list.push({
        doorId: door.id,
        state,
        fromZone: fromBounds,
        toZone: toBounds,
      })
    }
    return list
  }, [match.navigation.graph, zoneBoundsById])

  const handleRequestMove = useCallback(
    (targetZoneId: ZoneId) => {
      if (!activeCharacter || match.mission.status !== 'in_progress') return
      if (activeCharacter.actionsRemaining <= 0) {
        const msg = explainCommandRejection('INSUFFICIENT_ACTIONS')
        appendLog('rejection', msg, activeCharacter.characterId, 'INSUFFICIENT_ACTIONS')
        return
      }
      const res = moveEntity(match.navigation, {
        commandId: `move-${Date.now()}`,
        entityId: activeCharacterId,
        playerId: match.activePlayerId,
        targetZoneId,
      })
      if (!res.ok) {
        const msg = explainCommandRejection(res.errorCode ?? 'INVALID_MOVE', res.errorMessage)
        appendLog('rejection', msg, match.characterDefinitions[activeCharacterId]?.name, res.errorCode)
        return
      }
      const spent = Math.max(1, res.costApplied)
      setMatch(prev => ({
        ...prev,
        revision: prev.revision + 1,
        navigation: res.state,
        characters: {
          ...prev.characters,
          [activeCharacterId]: {
            ...prev.characters[activeCharacterId],
            actionsRemaining: Math.max(0, prev.characters[activeCharacterId].actionsRemaining - spent),
          },
        },
      }))
      setSelectedZoneId(targetZoneId)
      appendLog(
        'action',
        `Moveu para ${targetZoneId} (-${spent} ação).`,
        match.characterDefinitions[activeCharacterId]?.name,
      )
    },
    [activeCharacter, activeCharacterId, match, appendLog],
  )

  const handleRequestOpenDoor = useCallback(
    (doorId: DoorId) => {
      if (!activeCharacter || match.mission.status !== 'in_progress') return
      if (activeCharacter.actionsRemaining <= 0) {
        appendLog('rejection', explainCommandRejection('INSUFFICIENT_ACTIONS'), undefined, 'INSUFFICIENT_ACTIONS')
        return
      }
      const res = openDoor(match.navigation, {
        commandId: `door-${Date.now()}`,
        entityId: activeCharacterId,
        playerId: match.activePlayerId,
        doorId,
      })
      if (!res.ok) {
        appendLog(
          'rejection',
          explainCommandRejection(res.errorCode ?? 'INVALID_DOOR', res.errorMessage),
          undefined,
          res.errorCode,
        )
        return
      }
      setMatch(prev => ({
        ...prev,
        revision: prev.revision + 1,
        navigation: res.state,
        characters: {
          ...prev.characters,
          [activeCharacterId]: {
            ...prev.characters[activeCharacterId],
            actionsRemaining: Math.max(0, prev.characters[activeCharacterId].actionsRemaining - 1),
          },
        },
      }))
      appendLog('action', `Abriu a porta ${doorId} (-1 ação).`, match.characterDefinitions[activeCharacterId]?.name)
    },
    [activeCharacter, activeCharacterId, match, appendLog],
  )

  const handleHudAction = useCallback(
    (intent: HudActionIntent) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId
      if (match.mission.status !== 'in_progress') return

      if (intent.type === 'move') {
        const firstDest = boardView.accessibleDestinationIds[0]
        if (firstDest) {
          handleRequestMove(firstDest)
        } else {
          appendLog('rejection', 'Nenhuma zona adjacente acessível no momento.', actorName)
        }
        return
      }

      if (intent.type === 'open_door') {
        const closedDoor = doorPlacements.find(d => d.state === 'closed')
        if (closedDoor) {
          handleRequestOpenDoor(closedDoor.doorId)
        } else {
          appendLog('rejection', 'Não há portas fechadas disponíveis para abrir.', actorName)
        }
        return
      }

      if (intent.type === 'search') {
        if (!activeCharacter || activeCharacter.actionsRemaining <= 0) {
          appendLog('rejection', explainCommandRejection('INSUFFICIENT_ACTIONS'), actorName, 'INSUFFICIENT_ACTIONS')
          return
        }
        const drawPile = match.equipmentDeck.drawPile
        if (drawPile.length === 0) {
          appendLog('rejection', 'O baralho de equipamentos está esgotado.', actorName, 'DECK_EMPTY')
          return
        }
        const [drawnCard, ...restPile] = drawPile
        setMatch(prev => ({
          ...prev,
          revision: prev.revision + 1,
          equipmentDeck: {
            ...prev.equipmentDeck,
            drawPile: restPile,
            discardPile: [...prev.equipmentDeck.discardPile, drawnCard],
          },
          characters: {
            ...prev.characters,
            [activeCharacterId]: {
              ...prev.characters[activeCharacterId],
              actionsRemaining: Math.max(0, prev.characters[activeCharacterId].actionsRemaining - 1),
            },
          },
        }))
        appendLog('action', `Buscou na zona e encontrou ${drawnCard.definitionId} (-1 ação).`, actorName)
        return
      }

      if (intent.type === 'attack') {
        if (!activeCharacter || activeCharacter.actionsRemaining <= 0) {
          appendLog('rejection', explainCommandRejection('INSUFFICIENT_ACTIONS'), actorName, 'INSUFFICIENT_ACTIONS')
          return
        }
        const livingEnemies = match.enemies.filter(e => e.health > 0)
        const target =
          livingEnemies.find(e => e.id === targetedEnemyId) ??
          livingEnemies.find(e => e.zoneId === match.navigation.entities[activeCharacterId]?.zoneId) ??
          livingEnemies[0]

        if (!target) {
          appendLog('rejection', 'Não há inimigos vivos no tabuleiro para atacar.', actorName)
          return
        }

        let seedCursor = rngSeed
        const rolls: number[] = []
        for (let i = 0; i < 3; i += 1) {
          const r = nextSeededD6(seedCursor)
          rolls.push(r.value)
          seedCursor = r.nextSeed
        }
        setRngSeed(seedCursor)

        const threshold = 4
        const hits = rolls.filter(v => v >= threshold).length
        const eliminated = hits >= target.health
        const targetDef = match.enemyDefinitions[target.typeId]
        const xpGained = eliminated ? (targetDef?.maxHealth ?? 1) : 0
        const attackId = `atk-${Date.now()}`

        setMatch(prev => ({
          ...prev,
          revision: prev.revision + 1,
          enemies: prev.enemies.map(e =>
            e.id === target.id ? { ...e, health: Math.max(0, e.health - hits) } : e,
          ),
          characters: {
            ...prev.characters,
            [activeCharacterId]: {
              ...prev.characters[activeCharacterId],
              xp: prev.characters[activeCharacterId].xp + xpGained,
              actionsRemaining: Math.max(0, prev.characters[activeCharacterId].actionsRemaining - 1),
            },
          },
        }))

        setDiceRoll({
          id: attackId,
          rolls,
          threshold,
          hits,
          subtitle: `${actorName} → ${targetDef?.name ?? target.typeId}`,
        })
        setCombatBanner({
          attackId,
          attackerId: activeCharacterId,
          attackerName: actorName,
          weaponName: 'Arma Equipada',
          targetName: targetDef?.name ?? target.typeId,
          rolls,
          accuracy: threshold,
          hits,
          totalDamage: hits,
          eliminatedEnemies: eliminated ? [{ id: target.id, name: targetDef?.name ?? target.typeId }] : [],
          xpGained,
        })
        appendLog(
          'combat',
          `Atacou ${targetDef?.name ?? target.typeId}: dados [${rolls.join(', ')}] → ${hits} acerto(s)${eliminated ? ' (eliminado!)' : ''}.`,
          actorName,
        )
        return
      }

      if (intent.type === 'interact') {
        const currentZone = match.navigation.entities[activeCharacterId]?.zoneId
        if (!currentZone) return
        const res = applyMissionCommand(match.missionDefinition, match.mission, {
          type: 'LIGHT_BEACON',
          survivorId: activeCharacterId,
          zoneId: currentZone,
        })
        if (!res.ok) {
          appendLog('rejection', res.errorMessage ?? 'Não foi possível interagir nesta zona.', actorName)
          return
        }
        setMatch(prev => ({
          ...prev,
          revision: prev.revision + 1,
          mission: res.state,
          characters: {
            ...prev.characters,
            [activeCharacterId]: {
              ...prev.characters[activeCharacterId],
              actionsRemaining: Math.max(0, prev.characters[activeCharacterId].actionsRemaining - 1),
            },
          },
        }))
        appendLog('mission', `Farol aceso na zona ${currentZone}!`, actorName)
        return
      }

      if (intent.type === 'end_turn') {
        const currentIdx = match.turnOrder.indexOf(match.activePlayerId)
        const nextIdx = (currentIdx + 1) % match.turnOrder.length
        const wrappedRound = nextIdx === 0
        const nextPlayerId = match.turnOrder[nextIdx]
        const nextParticipant = match.participants.find(p => p.playerId === nextPlayerId)

        let nextEnemies = match.enemies
        let hordeSummary = ''
        if (wrappedRound) {
          const livingEnemyRecord = Object.fromEntries(
            match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
          )
          const survivorRecord = Object.fromEntries(
            match.participants.map(p => [
              p.characterId,
              {
                id: p.characterId,
                zoneId: match.navigation.entities[p.characterId]?.zoneId ?? scenarioSpec.startZoneId,
                health: match.characters[p.characterId].health,
              },
            ]),
          )
          const hordeRes = activateHorde({
            graph: match.navigation.graph,
            enemies: livingEnemyRecord,
            definitions: match.enemyDefinitions,
            survivors: survivorRecord,
            litZones: match.mission.litZones,
          })
          nextEnemies = Object.values(hordeRes.state.enemies)
          hordeSummary = ` Horda ativada (${hordeRes.decisions.length} decisão(ões)).`
        }

        setMatch(prev => {
          const refreshedCharacters = { ...prev.characters }
          if (wrappedRound) {
            for (const p of prev.participants) {
              const def = prev.characterDefinitions[p.characterId]
              refreshedCharacters[p.characterId] = {
                ...refreshedCharacters[p.characterId],
                actionsRemaining: def?.baseActionsPerTurn ?? 3,
              }
            }
          }
          return {
            ...prev,
            revision: prev.revision + 1,
            round: wrappedRound ? prev.round + 1 : prev.round,
            activePlayerId: nextPlayerId,
            enemies: nextEnemies,
            characters: refreshedCharacters,
          }
        })

        if (nextParticipant) {
          setSelectedCharacterId(nextParticipant.characterId)
        }
        appendLog(
          'system',
          `Turno encerrado. Próximo: ${nextParticipant?.displayName ?? nextPlayerId}.${hordeSummary}`,
          actorName,
        )
      }
    },
    [
      activeCharacter,
      activeCharacterId,
      boardView.accessibleDestinationIds,
      doorPlacements,
      handleRequestMove,
      handleRequestOpenDoor,
      match,
      rngSeed,
      scenarioSpec.startZoneId,
      targetedEnemyId,
      appendLog,
    ],
  )

  const missionStatusView = useMemo<MissionStatusView>(
    () => ({
      missionId: match.missionDefinition.id,
      missionName: `${match.missionDefinition.name}${roomCode ? ` · Sala ${roomCode}` : ''}`,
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
    [match, activeParticipant, roomCode],
  )

  return (
    <div className={styles.stage}>
      <div className={styles.canvasHost}>
        <CameraProvider>
          <Canvas
            frameloop="demand"
            orthographic
            shadows
            dpr={[1, 1.5]}
            camera={{ position: [8, 22, 16], near: 0.1, far: 150 }}
          >
            <color attach="background" args={['#110e0c']} />
            <CameraController boardBounds={boardBounds} />
            <BoardRenderer tiles={boardTiles} showTableFrame>
              <NavigationLayer
                boardView={boardView}
                zoneBounds={zoneBoundsById}
                hoveredZoneId={hoveredZoneId}
                selectedEntityId={activeCharacterId}
                pathPreview={pathPreview}
                onHoverZone={setHoveredZoneId}
                onSelectZone={setSelectedZoneId}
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
                  setTargetedEnemyId(intent.enemyId)
                  setSelectedZoneId(intent.zoneId)
                }}
              />

              {doorPlacements.map(door => (
                <DoorMarker3D
                  key={door.doorId}
                  doorId={door.doorId}
                  state={door.state}
                  fromZone={door.fromZone}
                  toZone={door.toZone}
                  onOpenDoorIntent={intent => handleRequestOpenDoor(intent.doorId)}
                />
              ))}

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

              {match.spawnZones.map(zoneId => {
                const bounds = zoneBoundsById[zoneId]
                if (!bounds) return null
                return (
                  <SpawnZoneMarker3D
                    key={`spawn-${zoneId}`}
                    id={`spawn-${zoneId}`}
                    zone={bounds}
                    active
                  />
                )
              })}
            </BoardRenderer>
          </Canvas>
        </CameraProvider>
      </div>

      <div className={styles.cameraHint}>
        Arrastar: Pan · Shift+Arrastar / Botão direito: Girar · Scroll: Zoom · R: Reset · F: Enquadrar
      </div>

      <GameHudLayout
        topSlot={<MissionStatusHud mission={missionStatusView} />}
        bannerSlot={
          combatBanner ? (
            <CombatResultBanner
              result={combatBanner}
              onDismiss={() => setCombatBanner(null)}
            />
          ) : null
        }
        rightSlot={
          <CharacterSheetPanel
            sheets={sheets}
            selectedCharacterId={selectedCharacterId}
            onSelectCharacter={setSelectedCharacterId}
            isOpen={isSheetOpen}
            onToggleOpen={setIsSheetOpen}
          />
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
            extraAvailability={{
              canInteract: match.beaconZones.includes(
                match.navigation.entities[activeCharacterId]?.zoneId ?? '',
              ),
              interactLabel: 'Acender Farol',
            }}
          />
        }
      />

      {diceRoll ? (
        <div className={styles.diceDock}>
          <DiceTrayOverlay
            rollId={diceRoll.id}
            rolls={diceRoll.rolls}
            threshold={diceRoll.threshold}
            hits={diceRoll.hits}
            subtitle={diceRoll.subtitle}
            onClose={() => setDiceRoll(null)}
          />
        </div>
      ) : null}
    </div>
  )
}
