import { Canvas } from '@react-three/fiber'
import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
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
  type PlayableMatchState,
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
import { resolveAttack,validateAttack,type CombatState,type WeaponProfile } from '../../../packages/engine/combat'
import { awardCharacterXp } from '../../../packages/engine/characters'
import { returnSpawnedEnemyToReserve } from '../../../packages/engine/spawning'
import { activateHorde } from '../../../packages/engine/enemies'
import { applyMissionCommand } from '../../../packages/engine/missions'
import styles from './GameApp.module.css'
import { getVinishPreset, MAX_VINISH_ON_BOARD, projectVinishMovement } from './visual/enemies/vinishModels'
import {nextGroupTurn,localRoster,type compileParty} from './localParty'
import {attackBonuses,blackPlagueManual,blueSkills,hasFreeMove,laterSkills} from './blackPlagueParty'
import {useGameAudio} from './audio/useGameAudio'

export interface GameTable3DProps {
  readonly scenarioNumber: ScenarioNumber
  readonly roomCode?: string | null
  readonly playerNames?: readonly string[]
  readonly localParty?: ReturnType<typeof compileParty>
  readonly initialMatch?: PlayableMatchState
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

const CharacterPreview = lazy(()=>import('./visual/survivors/CharacterPreview'))

const PRESET_KEYS = Object.keys(SURVIVOR_MODEL_PRESETS)

export function GameTable3D({ scenarioNumber, roomCode, playerNames, localParty, initialMatch }: GameTable3DProps) {
  const participants = useMemo(() => {
    if (localParty) return localParty.participants
    if (!playerNames || playerNames.length === 0) return DEFAULT_PARTICIPANTS
    return playerNames.slice(0, 4).map((name, idx) => ({
      playerId: `p${idx + 1}`,
      characterId: DEFAULT_CHARACTER_CATALOG[idx].id,
      displayName: name || DEFAULT_PARTICIPANTS[idx % DEFAULT_PARTICIPANTS.length].displayName,
    }))
  }, [localParty, playerNames])

  const [match, setMatch] = useState(() =>
    initialMatch ?? createPlayableMatch({
      scenarioId: scenarioNumber,
      seed: 2026 + scenarioNumber * 97,
      participants,
      characterCatalog:localParty ? localRoster : undefined,
    }),
  )
  const audio = useGameAudio(
    match.mission.status,
    match.enemies.filter(enemy => enemy.health > 0).length,
    Object.values(match.characters).some(character => character.health > 0 && character.health <= 1),
  )
  const [enemyMovements,setEnemyMovements] = useState<Readonly<Record<string, ZoneId>>>({})
  const [usedFreeActions,setUsedFreeActions] = useState<readonly string[]>([])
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

  const activeGroup = localParty?.groupByParticipant[match.activePlayerId]
  const canActWith = (playerId:string) => activeGroup===undefined
    ? playerId===match.activePlayerId : localParty?.groupByParticipant[playerId]===activeGroup
  const selectedParticipant = match.participants.find(p=>p.characterId===selectedCharacterId)
  const actingParticipant = selectedParticipant && canActWith(selectedParticipant.playerId)
    ? selectedParticipant : activeParticipant
  const activeCharacterId = actingParticipant?.characterId ?? selectedCharacterId
  const actingPlayerId = actingParticipant?.playerId ?? match.activePlayerId
  const activeCharacter = match.characters[activeCharacterId]
  const owner = localParty?.ownerByCharacter[activeCharacterId]
  const referenceId = selectedCharacterId as keyof typeof blueSkills
  const selectedSkill = blueSkills[referenceId]
  const later = laterSkills[referenceId]
  const canUseSelected = selectedParticipant ? canActWith(selectedParticipant.playerId) : false
  const freeMove = hasFreeMove(activeCharacterId,usedFreeActions)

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
        canActWith(participant.playerId) && match.mission.status === 'in_progress'
      return projectCharacterSheet({
        definition: charDef,
        state: charState,
        inventory,
        itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
        activePlayerId: isTurn ? participant.playerId : match.mission.status === 'in_progress' ? match.activePlayerId : 'closed:match',
        hasAccessibleMoves: isTurn && boardView.accessibleDestinationIds.length > 0,
        hasAdjacentClosedDoor: isTurn && Object.values(match.navigation.graph.doors).some(d => d.state === 'closed'),
        hasValidAttackTarget: isTurn && hasAnyLivingEnemy,
        canSearchDeck: isTurn && match.equipmentDeck.drawPile.length > 0,
      })
    })
  }, [match, activeGroup, localParty, boardView.accessibleDestinationIds.length])

  const selectedSheet = useMemo(
    () => sheets.find(s => s.characterId === selectedCharacterId) ?? sheets[0] ?? null,
    [sheets, selectedCharacterId],
  )

  const survivorEntries = useMemo<readonly SurvivorVisualEntry[]>(() => {
    return match.participants.map((participant, idx) => {
      const charState = match.characters[participant.characterId]
      const charDef = match.characterDefinitions[participant.characterId]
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
          isActiveTurn: canActWith(participant.playerId),
          isSelected: participant.characterId === selectedCharacterId,
          isDefeated: charState.health <= 0,
        },
        model: preset,
      }
    })
  }, [match, scenarioSpec.startZoneId, selectedCharacterId, activeGroup, localParty])

  const enemyInstances = useMemo<readonly EnemyVisualInstance[]>(() => {
    let detailedCount = 0
    return match.enemies
      .filter(enemy => enemy.health > 0)
      .map(enemy => {
        const candidate = getVinishPreset(enemy.typeId)
        const preset = candidate && detailedCount++ < MAX_VINISH_ON_BOARD ? candidate : undefined
        const from = zoneBoundsById[enemyMovements[enemy.id]]?.center
        const to = zoneBoundsById[enemy.zoneId]?.center
        const movement = preset && from && to ? projectVinishMovement(preset, from, to, match.round) : undefined
        return {
          id: enemy.id,
          typeId: enemy.typeId,
          zoneId: enemy.zoneId,
          health: enemy.health,
          maxHealth: match.enemyDefinitions[enemy.typeId]?.maxHealth ?? enemy.health,
          visualState: targetedEnemyId === enemy.id ? 'targeted' : 'idle',
          isTargeted: targetedEnemyId === enemy.id,
          modelUrl: preset ? import.meta.env.BASE_URL + 'models/enemies/' + preset.filename : undefined,
          facingRadians: movement?.facingRadians ?? (initialMatch ? Math.PI / 5 : undefined),
          transition: movement?.transition,
        }
      })
  }, [match.enemies, match.enemyDefinitions, match.round, targetedEnemyId, enemyMovements, zoneBoundsById, initialMatch])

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
      if (!canUseSelected || !activeCharacter || match.mission.status !== 'in_progress') return
      if (activeCharacter.actionsRemaining <= 0 && !freeMove) {
        const msg = explainCommandRejection('INSUFFICIENT_ACTIONS')
        appendLog('rejection', msg, activeCharacter.characterId, 'INSUFFICIENT_ACTIONS')
        return
      }
      const entity = match.navigation.entities[activeCharacterId]
      const res = moveEntity({...match.navigation, activePlayerId:actingPlayerId,
        entities:{...match.navigation.entities,[entity.id]:{...entity,actionsRemaining:activeCharacter.actionsRemaining+(freeMove?1:0)}}}, {
        commandId: `move-${Date.now()}`,
        entityId: activeCharacterId,
        playerId: actingPlayerId,
        targetZoneId,
      })
      if (!res.ok) {
        const msg = explainCommandRejection(res.errorCode ?? 'INVALID_MOVE', res.errorMessage)
        appendLog('rejection', msg, match.characterDefinitions[activeCharacterId]?.name, res.errorCode)
        return
      }
      const spent = Math.max(0, res.costApplied-(freeMove?1:0))
      audio.emit({type:'move'})
      if(freeMove) setUsedFreeActions(current=>[...current,activeCharacterId])
      setMatch(prev => ({
        ...prev,
        revision: prev.revision + 1,
        navigation: res.state,
        characters: {
          ...prev.characters,
          [activeCharacterId]: {
            ...prev.characters[activeCharacterId],
            zoneId: targetZoneId,
            actionsRemaining: Math.max(0, prev.characters[activeCharacterId].actionsRemaining - spent),
          },
        },
      }))
      setSelectedZoneId(targetZoneId)
      appendLog(
        'action',
        `Moveu para ${targetZoneId} ${spent===0?'(movimento gratuito)':'(-'+spent+' ação)'}.`,
        match.characterDefinitions[activeCharacterId]?.name,
      )
    },
    [activeCharacter, activeCharacterId, actingPlayerId, canUseSelected, freeMove, match, appendLog, audio.emit],
  )

  const handleRequestOpenDoor = useCallback(
    (doorId: DoorId) => {
      if (!canUseSelected || !activeCharacter || match.mission.status !== 'in_progress') return
      if (activeCharacter.actionsRemaining <= 0) {
        appendLog('rejection', explainCommandRejection('INSUFFICIENT_ACTIONS'), undefined, 'INSUFFICIENT_ACTIONS')
        return
      }
      const entity = match.navigation.entities[activeCharacterId]
      const res = openDoor({...match.navigation, activePlayerId:actingPlayerId,
        entities:{...match.navigation.entities,[entity.id]:{...entity,actionsRemaining:activeCharacter.actionsRemaining}}}, {
        commandId: `door-${Date.now()}`,
        entityId: activeCharacterId,
        playerId: actingPlayerId,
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
      audio.emit({type:'door'})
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
    [activeCharacter, activeCharacterId, actingPlayerId, canUseSelected, freeMove, match, appendLog, audio.emit],
  )

  const handleHudAction = useCallback(
    (intent: HudActionIntent) => {
      const actorName = match.characterDefinitions[activeCharacterId]?.name ?? activeCharacterId
      if (!canUseSelected || match.mission.status !== 'in_progress') return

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
        audio.emit({type:'search'})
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
        if (!activeCharacter) return
        const enemies = match.enemies.filter(e=>e.health>0)
        const targets = targetedEnemyId ? enemies.filter(e=>e.id===targetedEnemyId) : enemies
        const weapons = match.inventories[activeCharacterId].hands.flatMap(({definitionId})=>{
          const def = DEFAULT_ITEM_DEFINITIONS[definitionId]
          const meta = def?.metadata
          if(!meta || (def.category!=='weapon' && def.category!=='spell')) return []
          const profile:WeaponProfile={
            id:def.id,name:def.name,kind:def.category==='spell'?'magic':Number(meta.rangeMax)>0?'ranged':'melee',
            minRange:Number(meta.rangeMin),maxRange:Number(meta.rangeMax),dice:Number(meta.dice),
            accuracy:Number(meta.accuracy),damage:Number(meta.damage),
          }
          return [profile]
        })
        let chosen:{combat:CombatState;weapon:WeaponProfile;enemyId:string;free:boolean}|undefined
        for(const weapon of weapons){
          if(chosen) break
          const bonus=attackBonuses(activeCharacterId,weapon.kind,usedFreeActions.includes(activeCharacterId))
          const combat:CombatState={
            graph:match.navigation.graph,activePlayerId:actingPlayerId,weapons:{[weapon.id]:weapon},
            attackers:{[activeCharacterId]:{
              id:activeCharacterId,controllerId:actingPlayerId,zoneId:match.navigation.entities[activeCharacterId].zoneId,
              actionsRemaining:activeCharacter.actionsRemaining+(bonus.free?1:0),equippedWeaponIds:[weapon.id],
              diceBonus:bonus.diceBonus,accuracyModifier:bonus.accuracyModifier,
            }},
            enemies:Object.fromEntries(enemies.map(e=>[e.id,{id:e.id,typeId:e.typeId,zoneId:e.zoneId,health:e.health,armor:match.enemyDefinitions[e.typeId]?.armor??0,rewardXp:1}])),
            reservesByType:Object.fromEntries(Object.entries(match.spawning.pools).map(([id,pool])=>[id,pool.available])),defeatedEnemyIds:[],
          }
          for(const enemy of targets){
            if(validateAttack(combat,{attackerId:activeCharacterId,playerId:actingPlayerId,weaponId:weapon.id,targetEnemyId:enemy.id}).ok){
              chosen={combat,weapon,enemyId:enemy.id,free:bonus.free};break
            }
          }
        }
        if(!chosen){
          appendLog('rejection','Sem ataque válido: confira a arma equipada, alvo, alcance, linha de visão e ações.',actorName)
          return
        }
        const {combat,weapon,enemyId,free}=chosen
        let cursor=rngSeed
        const result=resolveAttack(combat,{attackerId:activeCharacterId,playerId:actingPlayerId,weaponId:weapon.id,targetEnemyId:enemyId},()=>{
          cursor=(cursor*1664525+1013904223)>>>0;return cursor/4294967296
        })
        if(!result.ok || !result.roll) return
        setRngSeed(cursor)
        if(free) setUsedFreeActions(prev=>[...prev,activeCharacterId])
        const {rolls,hits}=result.roll
        const threshold=weapon.accuracy
        const target=enemies.find(e=>e.id===enemyId)!
        const eliminated=result.enemyDefeated
        const targetDef=match.enemyDefinitions[target.typeId]
        const xpGained=eliminated?1:0
        const progressed = awardCharacterXp(activeCharacter, match.characterDefinitions[activeCharacterId], xpGained)
        audio.emit({
          type:'attack', weapon:weapon.kind, damage:result.totalDamage, defeated:eliminated,
          enemy:target.typeId, xp:xpGained, levelUp:progressed.dangerLevel !== activeCharacter.dangerLevel,
        })
        const attackId=`atk-${Date.now()}`
        setMatch(prev=>({
          ...prev,revision:prev.revision+1,
          enemies:prev.enemies.map(e=>e.id===enemyId?{...e,health:result.state.enemies[enemyId]?.health??0}:e),
          spawning:eliminated?returnSpawnedEnemyToReserve(prev.spawning,enemyId):prev.spawning,
          characters:{...prev.characters,[activeCharacterId]:{
            ...awardCharacterXp(prev.characters[activeCharacterId],prev.characterDefinitions[activeCharacterId],xpGained),
            actionsRemaining:result.state.attackers[activeCharacterId].actionsRemaining,
          }},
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
          weaponName: weapon.name,
          targetName: targetDef?.name ?? target.typeId,
          rolls,
          accuracy: threshold,
          hits,
          totalDamage: result.totalDamage,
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
        const {playerId:nextPlayerId,wrappedRound} = nextGroupTurn(
          match.turnOrder,match.activePlayerId,localParty?.groupByParticipant,
        )
        const nextParticipant = match.participants.find(p => p.playerId === nextPlayerId)

        let nextEnemies = match.enemies
        let hordeSummary = ''
        if (wrappedRound) {
          setUsedFreeActions([])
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
          audio.emit({type:'horde', enemies:hordeRes.activatedEnemyIds.map(id => livingEnemyRecord[id].typeId)})
          nextEnemies = Object.values(hordeRes.state.enemies)
          const moves: Record<string, ZoneId> = {}
          for (const enemy of nextEnemies) {
            const prevZone = livingEnemyRecord[enemy.id]?.zoneId
            if (prevZone && prevZone !== enemy.zoneId) moves[enemy.id] = prevZone
          }
          setEnemyMovements(moves)
          hordeSummary = ` Horda ativada (${hordeRes.decisions.length} decisão(ões)).`
        }
        audio.emit({type:'turn'})

        setMatch(prev => {
          const refreshedCharacters = { ...prev.characters }
          const refreshedEntities = { ...prev.navigation.entities }
          if (wrappedRound) {
            for (const p of prev.participants) {
              const def = prev.characterDefinitions[p.characterId]
              const actionsRemaining = (def?.baseActionsPerTurn ?? 3) +
                (refreshedCharacters[p.characterId].dangerLevel==='blue'?0:1)
              refreshedCharacters[p.characterId] = { ...refreshedCharacters[p.characterId], actionsRemaining }
              if(refreshedEntities[p.characterId]) {
                refreshedEntities[p.characterId] = { ...refreshedEntities[p.characterId], actionsRemaining }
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
            navigation:{...prev.navigation,activePlayerId:nextPlayerId,entities:refreshedEntities},
          }
        })

        if (nextParticipant) {
          setSelectedCharacterId(nextParticipant.characterId)
        }
        appendLog(
          'system',
          `Turno encerrado. Próximo: ${(nextParticipant && localParty?.ownerByCharacter[nextParticipant.characterId]) ?? nextParticipant?.displayName ?? nextPlayerId}.${hordeSummary}`,
          actorName,
        )
      }
    },
    [
      activeCharacter,
      activeCharacterId,
      actingPlayerId,
      canUseSelected,
      usedFreeActions,
      boardView.accessibleDestinationIds,
      doorPlacements,
      handleRequestMove,
      handleRequestOpenDoor,
      match,
      rngSeed,
      scenarioSpec.startZoneId,
      targetedEnemyId,
      localParty,
      appendLog,
      audio.emit,
    ],
  )

  const missionStatusView = useMemo<MissionStatusView>(
    () => ({
      missionId: match.missionDefinition.id,
      missionName: `${match.missionDefinition.name}${roomCode ? ` · Sala ${roomCode}` : ''}`,
      round: match.round,
      phase: match.mission.status === 'in_progress' ? 'players' : 'ended',
      activePlayerId: match.activePlayerId,
      activePlayerName: owner ? `${owner} · ${activeCharacter?.characterId ? match.characterDefinitions[activeCharacterId]?.name ?? '' : ''}` : activeParticipant?.displayName ?? match.activePlayerId,
      status: match.mission.status,
      objective: match.missionDefinition.objective,
      activeBeaconZones: match.mission.activeBeaconZones,
      litZones: match.mission.litZones,
      pressureLevel: match.pressure.level,
      outcomeReason: match.mission.outcomeReason,
    }),
    [match, activeParticipant, roomCode, owner, activeCharacter, activeCharacterId],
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

      <div className={styles.audioControls}>
        <button type="button" className={styles.navButton} onClick={audio.toggle} aria-pressed={audio.enabled}>
          {audio.enabled ? 'Silenciar áudio' : 'Ativar áudio'}
        </button>
        <label> Volume
          <input aria-label="Volume do áudio" type="range" min="0" max="1" step="0.05"
            value={audio.volume} onChange={event => audio.changeVolume(Number(event.target.value))} />
        </label>
        <a href={`${import.meta.env.BASE_URL}audio/credits.txt`} target="_blank" rel="noreferrer">Créditos</a>
        {audio.error && <span role="alert">{audio.error}</span>}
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
            referenceNote={selectedSkill ? <>
              <strong>{selectedSkill.name}</strong><br/>{selectedSkill.description}<br/>
              {selectedSkill.enabled?'Habilidade azul no protótipo.':'Habilidade azul: só referência, ainda não aplicada pelo jogo.'}
              <details>
                <summary>Progressão da ficha</summary>
                <p>Amarelo: uma ação extra por turno.</p>
                <p>Laranja: {later.orange}</p>
                <p>Vermelho: {later.red}</p>
                <small>Laranja e vermelho são referências. A seleção dessas habilidades ainda não é jogável.</small>
              </details>
              <a href={blackPlagueManual} target="_blank" rel="noreferrer">Manual do Black Plague</a><br/>
              {canUseSelected && (freeMove || (activeCharacterId==='baldric' && !usedFreeActions.includes(activeCharacterId))) &&
        <button type="button" className={styles.navButton}
          onClick={()=>handleHudAction({type:freeMove?'move':'attack',characterId:activeCharacterId})}>
          {freeMove?'Movimento gratuito':'Ataque mágico gratuito'}
        </button>}
              <Suspense fallback={null}><CharacterPreview variant={referenceId}/></Suspense>
            </> : undefined}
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
