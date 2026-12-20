import { useCallback, useMemo, useState } from 'react'
import { Play, RotateCcw } from '../icons'
import {
  listScenarioSummaries,
  type ScenarioNumber,
} from '../../../../../packages/engine/scenarios'
import {
  BLACK_PLAGUE_ZOMBIE_DECK,
  type DangerLevel,
  type EnemyTypeId,
  type ZombieCardCategory,
} from '../../../../../packages/engine/spawning'
import {
  DEBUG_SCENARIO_PRESETS,
  canSurvivorSearch,
  createDebugScenarioPreset,
  debugDrawSpawnCard,
  debugMoveEnemy,
  debugMoveSurvivor,
  debugRemoveEnemy,
  debugRunEndPhase,
  debugRunFullRoundEnd,
  debugRunSpawnStep,
  debugRunZombieActivationStep,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSetZoneNoise,
  debugSpawnEnemy,
  dispatchSoloCommand,
  formatZombieCardEffect,
  getAdjacentClosedDoors,
  getDebugInvariants,
  getEnemyTypeLabelPt,
  getValidAttackTargetIds,
  stackZombieDeckTop,
  type DebugDrawnCardView,
  type DebugEnemyMoveRecord,
  type DebugEventCategory,
  type DebugScenarioPresetId,
  type DebugSimulationEvent,
  type DebugStepSummary,
  type SoloCommand,
  type SoloDifficulty,
  type SoloMatchState,
} from '../../../../../packages/engine/singleplayer'
import type { ZoneId } from '../../../../../packages/engine/navigation'
import styles from './GameplayLoopSimulator.module.css'

const ENEMY_TYPES: readonly EnemyTypeId[] = [
  'walker',
  'runner',
  'fatty',
  'abomination',
  'necromancer',
]

const DANGER_LABELS: Readonly<Record<DangerLevel, string>> = {
  blue: 'Azul',
  yellow: 'Amarelo',
  orange: 'Laranja',
  red: 'Vermelho',
}

const DANGER_XP: Readonly<Record<DangerLevel, number>> = {
  blue: 0,
  yellow: 7,
  orange: 19,
  red: 43,
}

type LogFilter = 'all' | 'attack' | 'move' | 'card_spawn' | 'death'

function dangerBadgeClass(level: DangerLevel): string {
  if (level === 'yellow') return styles.badgeYellow
  if (level === 'orange') return styles.badgeOrange
  if (level === 'red') return styles.badgeRed
  return styles.badgeBlue
}

function eventClass(cat: DebugEventCategory): string {
  if (cat === 'attack') return styles.eventAttack
  if (cat === 'death') return styles.eventDeath
  if (cat === 'move') return styles.eventMove
  if (cat === 'spawn') return styles.eventSpawn
  if (cat === 'card') return styles.eventCard
  if (cat === 'phase') return styles.eventPhase
  return ''
}

export function GameplayLoopSimulator() {
  const scenarios = useMemo(() => listScenarioSummaries(), [])

  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(4)
  const [difficulty, setDifficulty] = useState<SoloDifficulty>('normal')
  const [seed, setSeed] = useState<number>(2026)
  const [activePreset, setActivePreset] = useState<DebugScenarioPresetId>('standard')

  const [initialSetup] = useState<DebugStepSummary>(() =>
    createDebugScenarioPreset('standard', { scenarioId: 4, difficulty: 'normal', seed: 2026 }),
  )

  const [soloState, setSoloState] = useState<SoloMatchState>(initialSetup.state)
  const [eventHistory, setEventHistory] = useState<readonly DebugSimulationEvent[]>(
    initialSetup.events,
  )
  const [lastDrawnCards, setLastDrawnCards] = useState<readonly DebugDrawnCardView[]>([])
  const [lastMoves, setLastMoves] = useState<readonly DebugEnemyMoveRecord[]>([])
  const [lastSpawnedIds, setLastSpawnedIds] = useState<readonly string[]>([])
  const [lastAttackedZones, setLastAttackedZones] = useState<readonly ZoneId[]>([])
  const [statusMessage, setStatusMessage] = useState<string>(initialSetup.message)

  // Controles de seleção
  const [selectedZoneId, setSelectedZoneId] = useState<ZoneId>(
    () => initialSetup.state.match.spawnZones[0] ?? Object.keys(initialSetup.state.match.navigation.graph.zones)[0] ?? '',
  )
  const [cardCategoryFilter, setCardCategoryFilter] = useState<'all' | ZombieCardCategory>('all')
  const [selectedCardId, setSelectedCardId] = useState<string>('Z47')
  const [spawnTypeId, setSpawnTypeId] = useState<EnemyTypeId>('walker')
  const [spawnCount, setSpawnCount] = useState<number>(1)
  const [logFilter, setLogFilter] = useState<LogFilter>('all')

  const match = soloState.match
  const invariants = useMemo(() => getDebugInvariants(soloState), [soloState])
  const dangerLevel = invariants.highestDangerLevel

  const activeParticipant = useMemo(
    () =>
      match.participants.find(p => p.playerId === match.activePlayerId) ??
      match.participants[0],
    [match.participants, match.activePlayerId],
  )
  const activeCharId = activeParticipant?.characterId ?? ''
  const activeChar = match.characters[activeCharId]

  const allZoneIds = useMemo(
    () => Object.keys(match.navigation.graph.zones).sort(),
    [match.navigation.graph.zones],
  )

  const effectiveSelectedZoneId = match.navigation.graph.zones[selectedZoneId]
    ? selectedZoneId
    : match.spawnZones[0] ?? allZoneIds[0] ?? ''

  const applyStepResult = useCallback((res: DebugStepSummary) => {
    setSoloState(res.state)
    setStatusMessage(res.message)
    if (res.events.length > 0) {
      setEventHistory(prev => [...res.events, ...prev].slice(0, 120))
    }
    if (res.drawnCards.length > 0) {
      setLastDrawnCards(res.drawnCards)
    }
    if (res.enemyMoves.length > 0) {
      setLastMoves(res.enemyMoves)
    } else if (res.enemyAttacks.length > 0 || res.drawnCards.length > 0) {
      setLastMoves([])
    }
    if (res.spawnedEnemies.length > 0) {
      setLastSpawnedIds(res.spawnedEnemies.map(s => s.id))
    } else if (res.enemyMoves.length > 0 || res.enemyAttacks.length > 0) {
      setLastSpawnedIds([])
    }
    if (res.enemyAttacks.length > 0) {
      setLastAttackedZones([...new Set(res.enemyAttacks.map(a => a.zoneId))])
    } else if (res.drawnCards.length > 0 || res.enemyMoves.length > 0) {
      setLastAttackedZones([])
    }
  }, [])

  const loadPreset = useCallback(
    (
      presetId: DebugScenarioPresetId,
      overrides?: { scenarioId?: ScenarioNumber; difficulty?: SoloDifficulty; seed?: number },
    ) => {
      const nextScenario = overrides?.scenarioId ?? scenarioNumber
      const nextDiff = overrides?.difficulty ?? difficulty
      const nextSeed = overrides?.seed ?? seed
      setActivePreset(presetId)
      const res = createDebugScenarioPreset(presetId, {
        scenarioId: nextScenario,
        difficulty: nextDiff,
        seed: nextSeed,
      })
      setSoloState(res.state)
      setEventHistory(res.events)
      setLastDrawnCards([])
      setLastMoves([])
      setLastSpawnedIds([])
      setLastAttackedZones([])
      setStatusMessage(res.message)
      const firstSpawn =
        res.state.match.spawnZones[0] ??
        Object.keys(res.state.match.navigation.graph.zones)[0] ??
        ''
      setSelectedZoneId(firstSpawn)
    },
    [scenarioNumber, difficulty, seed],
  )

  const runHeroCommand = useCallback(
    (cmd: SoloCommand) => {
      const res = dispatchSoloCommand(soloState, cmd)
      setSoloState(res.state)
      setStatusMessage(res.message)
      const ev: DebugSimulationEvent = {
        id: `hero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category: res.combat ? 'attack' : 'action',
        title: res.ok ? `Ação: ${cmd.type}` : `Recusado: ${cmd.type}`,
        detail: res.message,
      }
      setEventHistory(prev => [ev, ...prev].slice(0, 120))
      if (res.roundResolution) {
        const cards: DebugDrawnCardView[] = (res.roundResolution.drawnSpawnCardIds ?? [])
          .map((id, idx) => {
            const card = res.state.zombieDeck.cardsById[id]
            if (!card) return null
            const zoneId =
              res.state.spawnTokens[idx % Math.max(1, res.state.spawnTokens.length)]?.zoneId ?? ''
            return {
              card,
              zoneId,
              dangerLevel,
              wrapAroundPass: false,
              reshuffledBeforeDraw: false,
              effectSummary: formatZombieCardEffect(card, dangerLevel),
              spawnedCount: 0,
            }
          })
          .filter((c): c is DebugDrawnCardView => c !== null)
        if (cards.length > 0) setLastDrawnCards(cards)
      }
    },
    [soloState, dangerLevel],
  )

  // Cartas disponíveis no seletor
  const availableCards = useMemo(() => {
    const inDeck = BLACK_PLAGUE_ZOMBIE_DECK.filter(c => Boolean(soloState.zombieDeck.cardsById[c.id]))
    if (cardCategoryFilter === 'all') return inDeck
    return inDeck.filter(c => c.category === cardCategoryFilter)
  }, [soloState.zombieDeck.cardsById, cardCategoryFilter])

  const effectiveSelectedCardId = availableCards.some(c => c.id === selectedCardId)
    ? selectedCardId
    : availableCards[0]?.id ?? 'Z01'

  const validAttackTargets = useMemo(
    () => getValidAttackTargetIds(soloState, activeCharId),
    [soloState, activeCharId],
  )
  const adjacentClosedDoors = useMemo(
    () => getAdjacentClosedDoors(soloState, activeCharId),
    [soloState, activeCharId],
  )
  const searchEligibility = useMemo(
    () => canSurvivorSearch(soloState, activeCharId),
    [soloState, activeCharId],
  )

  const movedFromByEnemyId = useMemo(() => {
    const map = new Map<string, ZoneId>()
    for (const mv of lastMoves) {
      map.set(mv.enemyId, mv.fromZoneId)
    }
    return map
  }, [lastMoves])

  const newSpawnIdSet = useMemo(() => new Set(lastSpawnedIds), [lastSpawnedIds])
  const attackedZoneSet = useMemo(() => new Set(lastAttackedZones), [lastAttackedZones])
  const activeSpawnZoneSet = useMemo(
    () => new Set(soloState.spawnTokens.filter(t => t.active).map(t => t.zoneId)),
    [soloState.spawnTokens],
  )
  const beaconZoneSet = useMemo(() => new Set(match.beaconZones), [match.beaconZones])

  const filteredEvents = useMemo(() => {
    if (logFilter === 'all') return eventHistory
    if (logFilter === 'card_spawn') {
      return eventHistory.filter(e => e.category === 'card' || e.category === 'spawn')
    }
    return eventHistory.filter(e => e.category === logFilter)
  }, [eventHistory, logFilter])

  return (
    <div
      className={styles.simWorkspace}
      role="region"
      aria-label="Simulador de Gameplay Loop"
    >
      {/* COLUNA ESQUERDA: PRESETS, FIM DE TURNO, COMPRA DE CARTAS E SANDBOX */}
      <div className={styles.colLeft} aria-label="Controles de simulação">
        {/* Setup de Cenário */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Cenário & Seed</h2>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSmall}`}
              onClick={() => loadPreset(activePreset)}
              title="Reiniciar preset atual"
            >
              <RotateCcw size={11} aria-hidden="true" />
              Resetar
            </button>
          </div>

          <div className={styles.field}>
            <span>Missão</span>
            <select
              className={styles.select}
              aria-label="Selecionar cenário de simulação"
              value={scenarioNumber}
              onChange={e => {
                const next = Number(e.target.value) as ScenarioNumber
                setScenarioNumber(next)
                loadPreset(activePreset, { scenarioId: next })
              }}
            >
              {scenarios.map(s => (
                <option key={s.id} value={s.number}>
                  Missão {s.number} · {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.grid2}>
            <label className={styles.field}>
              Dificuldade
              <select
                className={styles.select}
                value={difficulty}
                onChange={e => {
                  const next = e.target.value as SoloDifficulty
                  setDifficulty(next)
                  loadPreset(activePreset, { difficulty: next })
                }}
              >
                <option value="normal">Normal</option>
                <option value="veteran">Veterano</option>
                <option value="nightmare">Pesadelo</option>
              </select>
            </label>

            <label className={styles.field}>
              Seed RNG
              <input
                type="number"
                className={styles.input}
                value={seed}
                onChange={e => {
                  const next = Number(e.target.value) || 1
                  setSeed(next)
                  loadPreset(activePreset, { seed: next })
                }}
              />
            </label>
          </div>
        </div>

        {/* Presets Rápidos */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Cenários de Validação</h2>
            <span className={styles.monoMeta}>{DEBUG_SCENARIO_PRESETS.length} presets</span>
          </div>
          <div className={styles.presetList}>
            {DEBUG_SCENARIO_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.presetBtn} ${
                  activePreset === preset.id ? styles.presetBtnActive : ''
                }`}
                title={preset.description}
                onClick={() => loadPreset(preset.id)}
              >
                <span className={styles.presetName}>{preset.label}</span>
                <span className={styles.presetTag}>{preset.focusTag}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Simulação de Fim de Turno (Completo & Passo a Passo) */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Fim de Turno & Fase Zumbis</h2>
            <span className={styles.monoMeta}>Rodada {match.round}</span>
          </div>

          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={match.mission.status !== 'in_progress'}
            onClick={() => applyStepResult(debugRunFullRoundEnd(soloState))}
          >
            <Play size={13} aria-hidden="true" />
            Simular Fim de Rodada Completo
          </button>

          <button
            type="button"
            className={styles.btn}
            onClick={() => applyStepResult(debugRunZombieActivationStep(soloState))}
          >
            1. Ativar Zumbis (Atacar & Andar)
          </button>

          <button
            type="button"
            className={styles.btn}
            onClick={() => applyStepResult(debugRunSpawnStep(soloState))}
          >
            2. Comprar Cartas & Spawnar (Todas Zonas)
          </button>

          <button
            type="button"
            className={styles.btn}
            onClick={() => applyStepResult(debugRunEndPhase(soloState))}
          >
            3. End Phase (Recarregar & Nova Rodada)
          </button>
        </div>

        {/* Seleção & Compra de Cartas de Spawn (Z01–Z54) */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Baralho de Spawn (Z01–Z54)</h2>
            <span className={styles.monoMeta}>
              Pilha {soloState.zombieDeck.drawPile.length} · Desc{' '}
              {soloState.zombieDeck.discardPile.length}
            </span>
          </div>

          <div className={styles.row} role="group" aria-label="Filtrar categoria de carta">
            {(
              [
                ['all', 'Todas'],
                ['standard', 'Normal'],
                ['double_spawn', 'Double'],
                ['extra_activation', 'Extra'],
                ['necromancer', 'Necro'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                className={`${styles.btn} ${styles.btnSmall} ${
                  cardCategoryFilter === cat ? styles.btnActive : ''
                }`}
                onClick={() => setCardCategoryFilter(cat)}
              >
                {label}
              </button>
            ))}
          </div>

          <label className={styles.field}>
            Selecionar Carta (efeito no nível {DANGER_LABELS[dangerLevel]})
            <select
              className={styles.select}
              aria-label="Selecionar carta de spawn"
              value={effectiveSelectedCardId}
              onChange={e => setSelectedCardId(e.target.value)}
            >
              {availableCards.map(card => (
                <option key={card.id} value={card.id}>
                  {card.id} · {formatZombieCardEffect(card, dangerLevel)}
                </option>
              ))}
            </select>
          </label>

          <div className={styles.grid2}>
            <button
              type="button"
              className={styles.btn}
              onClick={() =>
                applyStepResult(stackZombieDeckTop(soloState, [effectiveSelectedCardId]))
              }
            >
              Empilhar no Topo
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSuccess}`}
              disabled={!effectiveSelectedZoneId}
              onClick={() =>
                applyStepResult(
                  debugDrawSpawnCard(soloState, {
                    zoneId: effectiveSelectedZoneId,
                    forcedCardId: effectiveSelectedCardId,
                  }),
                )
              }
            >
              Comprar na Zona
            </button>
          </div>

          <div className={styles.field}>
            <span>Próximas 5 no topo da pilha:</span>
            <div className={styles.deckQueue}>
              {soloState.zombieDeck.drawPile.slice(0, 5).map((id, idx) => (
                <span key={`${id}-${idx}`} className={styles.deckPill}>
                  {idx + 1}. {id}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Spawn Manual & Ruído na Zona Selecionada */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Sandbox · Zona {effectiveSelectedZoneId}</h2>
          </div>

          <div className={styles.grid2}>
            <label className={styles.field}>
              Tipo de Zumbi
              <select
                className={styles.select}
                aria-label="Tipo de zumbi para spawn manual"
                value={spawnTypeId}
                onChange={e => setSpawnTypeId(e.target.value as EnemyTypeId)}
              >
                {ENEMY_TYPES.map(t => (
                  <option key={t} value={t}>
                    {getEnemyTypeLabelPt(t)} ({match.spawning.pools[t]?.available ?? 0} res.)
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              Qtd
              <input
                type="number"
                min={1}
                max={10}
                className={styles.input}
                value={spawnCount}
                onChange={e => setSpawnCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
              />
            </label>
          </div>

          <div className={styles.grid3}>
            <button
              type="button"
              className={styles.btn}
              disabled={!effectiveSelectedZoneId}
              onClick={() =>
                applyStepResult(
                  debugSpawnEnemy(soloState, {
                    typeId: spawnTypeId,
                    zoneId: effectiveSelectedZoneId,
                    count: spawnCount,
                  }),
                )
              }
            >
              + Spawnar
            </button>
            <button
              type="button"
              className={styles.btn}
              disabled={!effectiveSelectedZoneId}
              onClick={() =>
                applyStepResult(
                  debugSetZoneNoise(
                    soloState,
                    effectiveSelectedZoneId,
                    (match.noiseByZone?.[effectiveSelectedZoneId] ?? 0) + 1,
                  ),
                )
              }
            >
              +1 Ruído
            </button>
            <button
              type="button"
              className={styles.btn}
              disabled={!effectiveSelectedZoneId}
              onClick={() =>
                applyStepResult(debugSetZoneNoise(soloState, effectiveSelectedZoneId, 0))
              }
            >
              Limpar Ruído
            </button>
          </div>
        </div>
      </div>

      {/* COLUNA CENTRAL: STATUS, TABULEIRO TÁTICO INTERATIVO, CARTAS COMPRADAS & AÇÕES DO HERÓI */}
      <div className={styles.colCenter} aria-label="Tabuleiro tático de simulação">
        <div className={styles.statusStrip}>
          <div className={styles.statusBadges}>
            <span className={styles.badge}>Rodada {match.round}</span>
            <span className={styles.badge}>Rev #{match.revision}</span>
            <span className={`${styles.badge} ${dangerBadgeClass(dangerLevel)}`}>
              Perigo: {DANGER_LABELS[dangerLevel]}
            </span>
            <span
              className={`${styles.badge} ${
                match.mission.status === 'victory'
                  ? styles.badgeOk
                  : match.mission.status === 'defeat'
                    ? styles.badgeErr
                    : ''
              }`}
            >
              {match.mission.status === 'in_progress'
                ? 'Em Andamento'
                : match.mission.status === 'victory'
                  ? 'Vitória'
                  : 'Derrota'}
            </span>
          </div>

          <div className={styles.statusBadges}>
            <span className={`${styles.badge} ${invariants.poolValid ? styles.badgeOk : styles.badgeErr}`}>
              Miniaturas {invariants.poolValid ? '✓' : '✕'}
            </span>
            <span
              className={`${styles.badge} ${
                invariants.zombieDeckValid ? styles.badgeOk : styles.badgeErr
              }`}
            >
              Baralho {invariants.zombieDeckTotal}/{invariants.zombieDeckExpected}{' '}
              {invariants.zombieDeckValid ? '✓' : '✕'}
            </span>
            <span
              className={`${styles.badge} ${
                invariants.inventoryValid ? styles.badgeOk : styles.badgeErr
              }`}
            >
              Cartas Equip {invariants.inventoryValid ? '✓' : '✕'}
            </span>
          </div>
        </div>

        {/* Feedback da última ação */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Último Resultado</h2>
            <span className={styles.monoMeta}>Zona selecionada: {effectiveSelectedZoneId}</span>
          </div>
          <div style={{ fontSize: 12, color: '#f7ead0', lineHeight: 1.4 }}>{statusMessage}</div>
        </div>

        {/* Barra de Ações Reais do Herói Ativo */}
        {activeChar ? (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>
                Ações do Herói Ativo:{' '}
                {match.characterDefinitions[activeCharId]?.name ?? activeCharId} ({activeChar.actionsRemaining}{' '}
                PA · Zona {activeChar.zoneId})
              </h2>
              <span className={styles.monoMeta}>
                HP {activeChar.health}/{activeChar.maxHealth} · XP {activeChar.xp}
              </span>
            </div>
            <div className={styles.row}>
              <button
                type="button"
                className={styles.btn}
                disabled={
                  match.mission.status !== 'in_progress' ||
                  !effectiveSelectedZoneId ||
                  effectiveSelectedZoneId === activeChar.zoneId
                }
                onClick={() =>
                  runHeroCommand({ type: 'move', targetZoneId: effectiveSelectedZoneId })
                }
              >
                Mover → {effectiveSelectedZoneId}
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={
                  match.mission.status !== 'in_progress' || validAttackTargets.length === 0
                }
                onClick={() =>
                  runHeroCommand({ type: 'attack', targetEnemyId: validAttackTargets[0] })
                }
              >
                Atacar ({validAttackTargets.length} alvo{validAttackTargets.length === 1 ? '' : 's'})
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={match.mission.status !== 'in_progress' || !searchEligibility.allowed}
                title={searchEligibility.reason}
                onClick={() => runHeroCommand({ type: 'search' })}
              >
                Buscar
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={
                  match.mission.status !== 'in_progress' || adjacentClosedDoors.length === 0
                }
                onClick={() =>
                  runHeroCommand({ type: 'open_door', doorId: adjacentClosedDoors[0] })
                }
              >
                Abrir Porta ({adjacentClosedDoors.length})
              </button>
              <button
                type="button"
                className={styles.btn}
                disabled={match.mission.status !== 'in_progress'}
                onClick={() => runHeroCommand({ type: 'make_noise' })}
              >
                Fazer Barulho
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnActive}`}
                disabled={match.mission.status !== 'in_progress'}
                onClick={() => runHeroCommand({ type: 'end_turn' })}
              >
                Encerrar Turno ({match.characterDefinitions[activeCharId]?.name ?? activeCharId})
              </button>
            </div>
          </div>
        ) : null}

        {/* Cartas de Spawn Compradas Recentemente */}
        {lastDrawnCards.length > 0 ? (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Cartas de Spawn Compradas</h2>
              <span className={styles.monoMeta}>{lastDrawnCards.length} carta(s)</span>
            </div>
            <div className={styles.drawnCardGrid}>
              {lastDrawnCards.map((drawn, idx) => (
                <div key={`${drawn.card.id}-${idx}`} className={styles.spawnCardBox}>
                  <div className={styles.spawnCardTop}>
                    <span className={styles.spawnCardId}>{drawn.card.id}</span>
                    <span className={styles.monoMeta}>
                      Zona {drawn.zoneId}
                      {drawn.wrapAroundPass ? ' (wrap)' : ''}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#f4e3c0' }}>
                    {drawn.card.labelPt}
                  </div>
                  <div className={styles.spawnCardLevels}>
                    {(['blue', 'yellow', 'orange', 'red'] as const).map(lvl => (
                      <div
                        key={lvl}
                        className={`${styles.levelLine} ${
                          drawn.dangerLevel === lvl ? styles.levelLineActive : ''
                        }`}
                      >
                        <span>{DANGER_LABELS[lvl]}</span>
                        <span>{formatZombieCardEffect(drawn.card, lvl)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Grade de Zonas do Tabuleiro */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Tabuleiro Tático ({allZoneIds.length} zonas)</h2>
            <span className={styles.monoMeta}>Clique em uma zona para selecionar alvo</span>
          </div>
          <div className={styles.zoneGrid}>
            {allZoneIds.map(zoneId => {
              const zone = match.navigation.graph.zones[zoneId]
              const isSelected = zoneId === effectiveSelectedZoneId
              const isSpawn = activeSpawnZoneSet.has(zoneId)
              const isBeacon = beaconZoneSet.has(zoneId)
              const noise = match.noiseByZone?.[zoneId] ?? 0
              const heroesInZone = match.participants.filter(p => {
                const z =
                  match.navigation.entities[p.characterId]?.zoneId ??
                  match.characters[p.characterId]?.zoneId
                return z === zoneId
              })
              const enemiesInZone = match.enemies.filter(e => e.health > 0 && e.zoneId === zoneId)
              const hasNewSpawn = enemiesInZone.some(e => newSpawnIdSet.has(e.id))
              const wasAttacked = attackedZoneSet.has(zoneId)

              return (
                <button
                  key={zoneId}
                  type="button"
                  className={`${styles.zoneCard} ${
                    zone.category === 'building'
                      ? styles.zoneCardBuilding
                      : zone.category === 'vault'
                        ? styles.zoneCardVault
                        : ''
                  } ${isSelected ? styles.zoneCardSelected : ''} ${
                    wasAttacked ? styles.zoneCardAttacked : ''
                  } ${hasNewSpawn ? styles.zoneCardSpawned : ''}`}
                  onClick={() => setSelectedZoneId(zoneId)}
                >
                  <div className={styles.zoneTop}>
                    <span className={styles.zoneId}>{zoneId}</span>
                    <span className={styles.zoneKind}>{zone.category}</span>
                  </div>

                  {isSpawn || isBeacon || noise > 0 ? (
                    <div className={styles.zoneTags}>
                      {isSpawn ? <span className={styles.tagSpawn}>SPAWN</span> : null}
                      {isBeacon ? <span className={styles.tagSpecial}>FAROL</span> : null}
                      {noise > 0 ? <span className={styles.tagNoise}>RUÍDO ×{noise}</span> : null}
                    </div>
                  ) : null}

                  <div className={styles.entityChipList}>
                    {heroesInZone.map(p => {
                      const ch = match.characters[p.characterId]
                      const dead = ch.health <= 0
                      return (
                        <div
                          key={p.characterId}
                          className={`${styles.heroChip} ${dead ? styles.heroChipDead : ''}`}
                        >
                          <span>
                            {dead ? '☠ ' : p.playerId === match.activePlayerId ? '★ ' : ''}
                            {match.characterDefinitions[p.characterId]?.name ?? p.displayName}
                          </span>
                          <span>
                            {ch.health}/{ch.maxHealth}♥
                          </span>
                        </div>
                      )
                    })}

                    {enemiesInZone.map(enemy => {
                      const movedFrom = movedFromByEnemyId.get(enemy.id)
                      const isNew = newSpawnIdSet.has(enemy.id)
                      return (
                        <div
                          key={enemy.id}
                          className={`${styles.enemyChip} ${
                            movedFrom ? styles.enemyChipMoved : ''
                          } ${isNew ? styles.enemyChipNew : ''}`}
                        >
                          <span>{getEnemyTypeLabelPt(enemy.typeId)}</span>
                          <span>
                            {movedFrom ? `←${movedFrom}` : isNew ? 'NEW' : enemy.id.slice(-3)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* COLUNA DIREITA: SOBREVIVENTES, HORDA/RESERVA E LOG DETALHADO */}
      <div className={styles.colRight} aria-label="Inspetor de estado e eventos">
        {/* Sobreviventes */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Sobreviventes</h2>
            <span className={styles.monoMeta}>
              {match.participants.filter(p => match.characters[p.characterId].health > 0).length}/
              {match.participants.length} vivos
            </span>
          </div>

          {match.participants.map(p => {
            const ch = match.characters[p.characterId]
            const name = match.characterDefinitions[p.characterId]?.name ?? p.displayName
            const isActive = p.playerId === match.activePlayerId
            const dead = ch.health <= 0

            return (
              <div
                key={p.characterId}
                className={`${styles.survivorRow} ${
                  isActive ? styles.survivorRowActive : ''
                } ${dead ? styles.survivorRowDead : ''}`}
              >
                <div className={styles.cardHeader}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#f7e5c0' }}>
                    {dead ? '☠ ' : isActive ? '★ ' : ''}
                    {name}
                  </span>
                  <span className={`${styles.badge} ${dangerBadgeClass(ch.dangerLevel)}`}>
                    {DANGER_LABELS[ch.dangerLevel]} · {ch.xp} XP
                  </span>
                </div>

                <div className={styles.monoMeta}>
                  Zona {ch.zoneId} · HP {ch.health}/{ch.maxHealth} · PA {ch.actionsRemaining}
                </div>

                <div className={styles.row}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSmall}`}
                    onClick={() =>
                      applyStepResult(debugSetSurvivorHealth(soloState, p.characterId, ch.health - 1))
                    }
                  >
                    -1 HP
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                    onClick={() =>
                      applyStepResult(debugSetSurvivorHealth(soloState, p.characterId, 0))
                    }
                  >
                    Matar
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSmall} ${styles.btnSuccess}`}
                    onClick={() =>
                      applyStepResult(debugSetSurvivorHealth(soloState, p.characterId, ch.health + 1))
                    }
                  >
                    +1 HP
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSmall}`}
                    disabled={!effectiveSelectedZoneId}
                    onClick={() =>
                      applyStepResult(
                        debugMoveSurvivor(soloState, p.characterId, effectiveSelectedZoneId),
                      )
                    }
                  >
                    → {effectiveSelectedZoneId}
                  </button>
                </div>

                <div className={styles.row}>
                  {(['blue', 'yellow', 'orange', 'red'] as const).map(lvl => (
                    <button
                      key={lvl}
                      type="button"
                      className={`${styles.btn} ${styles.btnSmall} ${
                        ch.dangerLevel === lvl ? styles.btnActive : ''
                      }`}
                      onClick={() =>
                        applyStepResult(
                          debugSetSurvivorXp(soloState, p.characterId, DANGER_XP[lvl]),
                        )
                      }
                    >
                      {DANGER_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        {/* Horda & Estoque da Reserva */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Horda & Reserva</h2>
            <span className={styles.monoMeta}>
              {match.enemies.filter(e => e.health > 0).length} em campo
            </span>
          </div>

          <div className={styles.reserveGrid}>
            {ENEMY_TYPES.map(t => {
              const pool = match.spawning.pools[t]
              return (
                <div key={t} className={styles.reserveBox}>
                  <span className={styles.reserveLabel}>{getEnemyTypeLabelPt(t)}</span>
                  <span className={styles.reserveVal}>
                    {pool?.onBoard ?? 0}/{pool?.initialTotal ?? 0}
                  </span>
                </div>
              )
            })}
          </div>

          {match.enemies.length > 0 ? (
            <div className={styles.enemyList}>
              {match.enemies
                .filter(e => e.health > 0)
                .map(enemy => (
                  <div key={enemy.id} className={styles.enemyListRow}>
                    <span>
                      <strong>{getEnemyTypeLabelPt(enemy.typeId)}</strong>{' '}
                      <span className={styles.monoMeta}>({enemy.zoneId})</span>
                    </span>
                    <div className={styles.row}>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSmall}`}
                        disabled={!effectiveSelectedZoneId}
                        title={`Mover para ${effectiveSelectedZoneId}`}
                        onClick={() =>
                          applyStepResult(
                            debugMoveEnemy(soloState, enemy.id, effectiveSelectedZoneId),
                          )
                        }
                      >
                        → {effectiveSelectedZoneId}
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`}
                        title="Remover e devolver à reserva"
                        onClick={() => applyStepResult(debugRemoveEnemy(soloState, enemy.id))}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <span className={styles.monoMeta}>Nenhum zumbi no tabuleiro.</span>
          )}
        </div>

        {/* Log Detalhado de Eventos */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Log da Simulação</h2>
            <span className={styles.monoMeta}>{filteredEvents.length} eventos</span>
          </div>

          <div className={styles.row} role="group" aria-label="Filtrar eventos da simulação">
            {(
              [
                ['all', 'Todos'],
                ['attack', 'Ataques'],
                ['move', 'Mov.'],
                ['card_spawn', 'Cartas/Spawn'],
                ['death', 'Mortes'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.btn} ${styles.btnSmall} ${
                  logFilter === key ? styles.btnActive : ''
                }`}
                onClick={() => setLogFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className={styles.eventList}>
            {filteredEvents.map(ev => (
              <div key={ev.id} className={`${styles.eventItem} ${eventClass(ev.category)}`}>
                <span className={styles.eventTitle}>{ev.title}</span>
                <span className={styles.eventDetail}>{ev.detail}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
