import { useMemo, useState } from 'react'
import { Play, Sparkles, X } from '../icons'
import {
  listScenarioSummaries,
  type ScenarioNumber,
} from '../../../../../packages/engine/scenarios'
import {
  DEBUG_SCENARIO_PRESETS,
  createDebugScenarioPreset,
  debugDrawSpawnCard,
  debugMoveSurvivor,
  debugRunEndPhase,
  debugRunFullRoundEnd,
  debugRunSpawnStep,
  debugRunZombieActivationStep,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSetZoneNoise,
  debugSpawnEnemy,
  formatZombieCardEffect,
  getDebugInvariants,
  getEnemyTypeLabelPt,
  stackZombieDeckTop,
  type DebugScenarioPresetId,
  type DebugStepSummary,
  type SoloMatchState,
} from '../../../../../packages/engine/singleplayer'
import type { EnemyTypeId } from '../../../../../packages/engine/spawning'
import type { ZoneId } from '../../../../../packages/engine/navigation'
import styles from './DebugDirectorDrawer.module.css'

export interface DebugDirectorDrawerProps {
  readonly soloState: SoloMatchState
  readonly selectedZoneId: ZoneId | null
  readonly onApplyStep: (summary: DebugStepSummary, isPresetReload?: boolean) => void
  readonly onScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void
}

type DrawerTab = 'loop' | 'deck' | 'sandbox'
type CardCategoryFilter = 'all' | 'standard' | 'double_spawn' | 'extra_activation' | 'necromancer'

const DANGER_LABELS_PT: Readonly<Record<string, string>> = {
  blue: 'Azul',
  yellow: 'Amarelo',
  orange: 'Laranja',
  red: 'Vermelho',
}

export function DebugDirectorDrawer({
  soloState,
  selectedZoneId,
  onApplyStep,
  onScenarioChange,
}: DebugDirectorDrawerProps) {
  const [isOpen, setIsOpen] = useState(true)
  const [activeTab, setActiveTab] = useState<DrawerTab>('loop')
  const [activePreset, setActivePreset] = useState<DebugScenarioPresetId>('standard')
  const [cardFilter, setCardFilter] = useState<CardCategoryFilter>('all')
  const [selectedCardId, setSelectedCardId] = useState<string>('Z47')
  const [spawnEnemyType, setSpawnEnemyType] = useState<EnemyTypeId>('walker')
  const [spawnCount, setSpawnCount] = useState<number>(1)
  const [lastFeedback, setLastFeedback] = useState<string>(
    'Clique em qualquer preset ou botão abaixo para ver a ação acontecer no tabuleiro 3D.',
  )

  const scenarios = useMemo(() => listScenarioSummaries(), [])
  const match = soloState.match
  const invariants = useMemo(() => getDebugInvariants(soloState), [soloState])

  const allZoneIds = useMemo(
    () => Object.keys(match.navigation.graph.zones).sort(),
    [match.navigation.graph.zones],
  )
  const targetZoneId: ZoneId =
    (selectedZoneId && match.navigation.graph.zones[selectedZoneId] ? selectedZoneId : null) ??
    soloState.spawnTokens.find(t => t.active)?.zoneId ??
    match.spawnZones[0] ??
    allZoneIds[0] ??
    ''

  const allZombieCards = useMemo(
    () =>
      Object.values(soloState.zombieDeck.cardsById).sort((a, b) =>
        a.id.localeCompare(b.id, undefined, { numeric: true }),
      ),
    [soloState.zombieDeck.cardsById],
  )

  const filteredCards = useMemo(() => {
    if (cardFilter === 'all') return allZombieCards
    return allZombieCards.filter(c => c.category === cardFilter)
  }, [allZombieCards, cardFilter])

  const applyAndNotify = (summary: DebugStepSummary, isPresetReload = false) => {
    setLastFeedback(summary.message)
    onApplyStep(summary, isPresetReload)
  }

  const handleSelectPreset = (presetId: DebugScenarioPresetId, scenarioOverride?: ScenarioNumber) => {
    const nextScenario = scenarioOverride ?? match.scenarioNumber
    setActivePreset(presetId)
    const res = createDebugScenarioPreset(presetId, {
      scenarioId: nextScenario,
      difficulty: soloState.difficulty,
      seed: match.seed,
    })
    setLastFeedback(res.message)
    if (scenarioOverride !== undefined && scenarioOverride !== match.scenarioNumber && onScenarioChange) {
      onScenarioChange(scenarioOverride, res.state)
      return
    }
    onApplyStep(res, true)
  }

  if (!isOpen) {
    return (
      <div className={styles.dockWrap}>
        <button
          type="button"
          className={styles.togglePill}
          onClick={() => setIsOpen(true)}
          aria-label="Abrir painel Debug Loop 3D"
        >
          <Sparkles size={14} aria-hidden="true" />
          Debug Loop 3D · R{match.round}
        </button>
      </div>
    )
  }

  return (
    <aside className={styles.dockWrap} aria-label="Painel Debug do Gameplay Loop 3D">
      <div className={styles.drawer}>
        <div className={styles.drawerHeader}>
          <div className={styles.drawerTitleGroup}>
            <h2 className={styles.drawerTitle}>Debug Loop 3D</h2>
            <span className={styles.drawerSub}>
              Rodada {match.round} · Perigo {DANGER_LABELS_PT[invariants.highestDangerLevel]} ·{' '}
              Baralho {invariants.zombieDeckTotal}/{invariants.zombieDeckExpected}{' '}
              {invariants.zombieDeckValid && invariants.poolValid ? '✓' : '⚠'}
            </span>
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setIsOpen(false)}
            title="Minimizar painel para ver o tabuleiro 3D completo"
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.tabBar} role="tablist" aria-label="Seções do Debug Loop">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'loop'}
            className={`${styles.tabBtn} ${activeTab === 'loop' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveTab('loop')}
          >
            Fim de Turno
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'deck'}
            className={`${styles.tabBtn} ${activeTab === 'deck' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveTab('deck')}
          >
            Cartas ({soloState.zombieDeck.drawPile.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sandbox'}
            className={`${styles.tabBtn} ${activeTab === 'sandbox' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveTab('sandbox')}
          >
            Tabuleiro 3D
          </button>
        </div>

        <div className={styles.drawerBody}>
          <div className={styles.feedbackBox} role="status" aria-live="polite">
            {lastFeedback}
          </div>

          {activeTab === 'loop' ? (
            <>
              <div className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Simular Fim de Turno</h3>
                  <span className={styles.miniBadge}>No Tabuleiro 3D</span>
                </div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => applyAndNotify(debugRunFullRoundEnd(soloState))}
                >
                  <Play size={12} aria-hidden="true" />
                  Simular Fim de Rodada Completo
                </button>
                <button
                  type="button"
                  className={styles.btnStep}
                  onClick={() => applyAndNotify(debugRunZombieActivationStep(soloState))}
                >
                  1. Ativar Zumbis (Atacar &amp; Andar)
                </button>
                <button
                  type="button"
                  className={styles.btnStep}
                  onClick={() => applyAndNotify(debugRunSpawnStep(soloState))}
                >
                  2. Comprar Cartas &amp; Spawnar
                </button>
                <button
                  type="button"
                  className={styles.btnStep}
                  onClick={() => applyAndNotify(debugRunEndPhase(soloState))}
                >
                  3. End Phase (Recarregar &amp; Nova Rodada)
                </button>
              </div>

              <div className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Presets no Tabuleiro 3D</h3>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => handleSelectPreset(activePreset)}
                  >
                    Resetar
                  </button>
                </div>
                <label className={styles.field}>
                  Missão
                  <select
                    className={styles.select}
                    value={match.scenarioNumber}
                    onChange={e =>
                      handleSelectPreset(activePreset, Number(e.target.value) as ScenarioNumber)
                    }
                  >
                    {scenarios.map(sc => (
                      <option key={sc.number} value={sc.number}>
                        Missão {sc.number} · {sc.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={styles.presetGrid}>
                  {DEBUG_SCENARIO_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`${styles.presetBtn} ${
                        activePreset === preset.id ? styles.presetBtnActive : ''
                      }`}
                      onClick={() => handleSelectPreset(preset.id)}
                      title={preset.description}
                    >
                      <span className={styles.presetName}>{preset.label}</span>
                      <span className={styles.presetTag}>{preset.focusTag}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {activeTab === 'deck' ? (
            <div className={styles.section}>
              <div className={styles.sectionHeader}>
                <h3 className={styles.sectionTitle}>Baralho de Spawn (Z01–Z54)</h3>
                <span className={styles.miniBadge}>
                  Pilha {soloState.zombieDeck.drawPile.length} · Desc{' '}
                  {soloState.zombieDeck.discardPile.length}
                </span>
              </div>

              <div className={styles.pillRow} role="group" aria-label="Filtrar categoria de carta">
                {(
                  [
                    ['all', 'Todas'],
                    ['standard', 'Normal'],
                    ['double_spawn', 'Double'],
                    ['extra_activation', 'Extra'],
                    ['necromancer', 'Necro'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`${styles.pill} ${cardFilter === id ? styles.pillActive : ''}`}
                    onClick={() => {
                      setCardFilter(id)
                      const first = allZombieCards.find(c => id === 'all' || c.category === id)
                      if (first) setSelectedCardId(first.id)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className={styles.field}>
                Carta (efeito no nível {DANGER_LABELS_PT[invariants.highestDangerLevel]})
                <select
                  className={styles.select}
                  value={selectedCardId}
                  onChange={e => setSelectedCardId(e.target.value)}
                  aria-label="Selecionar carta de spawn"
                >
                  {filteredCards.map(card => (
                    <option key={card.id} value={card.id}>
                      {card.id} · {formatZombieCardEffect(card, invariants.highestDangerLevel)}
                    </option>
                  ))}
                </select>
              </label>

              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.btnStep}
                  onClick={() => applyAndNotify(stackZombieDeckTop(soloState, [selectedCardId]))}
                >
                  Empilhar no Topo
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() =>
                    applyAndNotify(
                      debugDrawSpawnCard(soloState, {
                        zoneId: targetZoneId,
                        forcedCardId: selectedCardId,
                      }),
                    )
                  }
                >
                  Comprar em {targetZoneId}
                </button>
              </div>

              <div className={styles.field}>
                Próximas 5 no topo:
                <div className={styles.deckPreview}>
                  {soloState.zombieDeck.drawPile.slice(0, 5).map((cid, idx) => (
                    <span key={`${cid}-${idx}`} className={styles.deckChip}>
                      {idx + 1}. {cid}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'sandbox' ? (
            <>
              <div className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Spawn &amp; Ruído · {targetZoneId}</h3>
                  <span className={styles.miniBadge}>Clique no 3D p/ mudar zona</span>
                </div>
                <div className={styles.row}>
                  <label className={styles.field}>
                    Zumbi
                    <select
                      className={styles.select}
                      value={spawnEnemyType}
                      onChange={e => setSpawnEnemyType(e.target.value as EnemyTypeId)}
                    >
                      {(['walker', 'runner', 'fatty', 'abomination', 'necromancer'] as const).map(
                        typeId => {
                          const pool = match.spawning.pools[typeId]
                          return (
                            <option key={typeId} value={typeId}>
                              {getEnemyTypeLabelPt(typeId)} ({pool?.available ?? 0} res.)
                            </option>
                          )
                        },
                      )}
                    </select>
                  </label>
                  <label className={styles.field} style={{ maxWidth: 64 }}>
                    Qtd
                    <input
                      type="number"
                      min={1}
                      max={10}
                      className={styles.input}
                      value={spawnCount}
                      onChange={e => setSpawnCount(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </label>
                </div>
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() =>
                      applyAndNotify(
                        debugSpawnEnemy(soloState, {
                          typeId: spawnEnemyType,
                          zoneId: targetZoneId,
                          count: spawnCount,
                        }),
                      )
                    }
                  >
                    + Spawnar 3D
                  </button>
                  <button
                    type="button"
                    className={styles.btnStep}
                    onClick={() =>
                      applyAndNotify(
                        debugSetZoneNoise(
                          soloState,
                          targetZoneId,
                          (match.noiseByZone?.[targetZoneId] ?? 0) + 1,
                        ),
                      )
                    }
                  >
                    +1 Ruído
                  </button>
                  <button
                    type="button"
                    className={styles.btnStep}
                    onClick={() => applyAndNotify(debugSetZoneNoise(soloState, targetZoneId, 0))}
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className={styles.section}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Sobreviventes</h3>
                  <span className={styles.miniBadge}>HP / Nível / Teleporte</span>
                </div>
                {match.participants.map(p => {
                  const ch = match.characters[p.characterId]
                  const name = match.characterDefinitions[p.characterId]?.name ?? p.displayName
                  return (
                    <div key={p.characterId} className={styles.survivorCard}>
                      <div className={styles.survivorTop}>
                        <span>{name}</span>
                        <span>
                          HP {ch.health}/{ch.maxHealth} · {DANGER_LABELS_PT[ch.dangerLevel]} ({ch.xp} XP)
                        </span>
                      </div>
                      <div className={styles.pillRow}>
                        <button
                          type="button"
                          className={styles.pill}
                          onClick={() =>
                            applyAndNotify(
                              debugSetSurvivorHealth(soloState, p.characterId, ch.health - 1),
                            )
                          }
                        >
                          -1 HP
                        </button>
                        <button
                          type="button"
                          className={`${styles.pill} ${styles.btnDanger}`}
                          onClick={() =>
                            applyAndNotify(debugSetSurvivorHealth(soloState, p.characterId, 0))
                          }
                        >
                          Matar
                        </button>
                        <button
                          type="button"
                          className={styles.pill}
                          onClick={() =>
                            applyAndNotify(
                              debugSetSurvivorHealth(soloState, p.characterId, ch.health + 1),
                            )
                          }
                        >
                          +1 HP
                        </button>
                        <button
                          type="button"
                          className={styles.pill}
                          onClick={() =>
                            applyAndNotify(
                              debugMoveSurvivor(soloState, p.characterId, targetZoneId),
                            )
                          }
                        >
                          → {targetZoneId}
                        </button>
                        {(
                          [
                            ['Azul', 0],
                            ['Amarelo', 7],
                            ['Laranja', 19],
                            ['Vermelho', 43],
                          ] as const
                        ).map(([lbl, xp]) => (
                          <button
                            key={lbl}
                            type="button"
                            className={styles.pill}
                            onClick={() =>
                              applyAndNotify(debugSetSurvivorXp(soloState, p.characterId, xp))
                            }
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </aside>
  )
}
