import { useEffect, useMemo, useState } from 'react'
import { Play, Sparkles, X } from '../icons'
import {
  DEFAULT_ITEM_DEFINITIONS,
  listScenarioSummaries,
  type ScenarioNumber,
} from '../../../../../packages/engine/scenarios'
import type { ItemDefinition, ItemInstance } from '../../../../../packages/engine/equipment'
import {
  DEBUG_SCENARIO_PRESETS,
  createDebugScenarioPreset,
  debugClearEnemiesInZone,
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
import { EQUIPMENT_STANCE_LABELS } from '../survivors/GltfSurvivorModel'
import {
  STUDIO_EQUIPMENT_GROUPS,
  getStudioEquipmentOption,
  resolveStudioEquipmentAssetId,
  resolveStudioEquipmentStance,
  type StudioEquipmentId,
} from './studioCatalog'
import styles from './DebugDirectorDrawer.module.css'

export interface DebugDirectorDrawerProps {
  readonly soloState: SoloMatchState
  readonly selectedZoneId: ZoneId | null
  readonly onApplyStep: (summary: DebugStepSummary, isPresetReload?: boolean) => void
  readonly onScenarioChange?: (scenario: ScenarioNumber, presetState: SoloMatchState) => void
}

export interface DebugArsenalSelection {
  readonly rightHandItemId: string
  readonly leftHandItemId: string
}

export interface DebugArsenalPreset {
  readonly id: string
  readonly label: string
  readonly rightHandItemId: StudioEquipmentId | ''
  readonly leftHandItemId: StudioEquipmentId | ''
}

export const DEBUG_ARSENAL_QUICK_PRESETS: readonly DebugArsenalPreset[] = [
  { id: 'sword', label: 'Espada', rightHandItemId: 'espada', leftHandItemId: '' },
  { id: 'sword-shield', label: 'Espada + Escudo', rightHandItemId: 'espada', leftHandItemId: 'escudo' },
  { id: 'longsword', label: 'Espada Longa', rightHandItemId: 'espada-longa', leftHandItemId: '' },
  { id: 'dual-daggers', label: 'Adagas Duplas', rightHandItemId: 'adaga', leftHandItemId: 'adaga' },
  { id: 'axe', label: 'Machado', rightHandItemId: 'machado', leftHandItemId: '' },
  { id: 'hammer', label: 'Martelo', rightHandItemId: 'martelo', leftHandItemId: '' },
  { id: 'long-bow', label: 'Arco Longo', rightHandItemId: 'arco-longo', leftHandItemId: '' },
  { id: 'orc-crossbow', label: 'Besta Orc', rightHandItemId: 'besta-orc', leftHandItemId: '' },
  { id: 'spell-scroll', label: 'Feitiço', rightHandItemId: 'pergaminho-feitico', leftHandItemId: '' },
  { id: 'torch-bile', label: 'Tocha + Bile', rightHandItemId: 'tocha', leftHandItemId: 'bilis-de-dragao' },
]

/**
 * Equipa diretamente itens da caixa base nas mãos (ou slot de armadura) de um sobrevivente
 * no modo Debug Loop 3D, atualizando imediatamente o modelo 3D e a postura no tabuleiro.
 */
export function applyDebugSurvivorEquipment(
  soloState: SoloMatchState,
  characterId: string,
  selection: DebugArsenalSelection,
): DebugStepSummary {
  const existingInv = soloState.match.inventories[characterId]
  const survivorName =
    soloState.match.characterDefinitions[characterId]?.name ?? characterId

  if (!existingInv) {
    return {
      ok: false,
      state: soloState,
      message: `Sobrevivente "${characterId}" não encontrado no tabuleiro.`,
      events: [],
      drawnCards: [],
      enemyMoves: [],
      enemyAttacks: [],
      spawnedEnemies: [],
      newlyDeadSurvivorIds: [],
      extraActivations: [],
    }
  }

  const nextRevision = soloState.match.revision + 1
  const nextDefinitions: Record<string, ItemDefinition> = {
    ...soloState.match.equipmentDeck.definitions,
  }
  const requestedIds = [selection.rightHandItemId, selection.leftHandItemId]
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean)

  const nextHands: ItemInstance[] = []
  let nextArmor: ItemInstance | null = existingInv.armor
  const appliedLabels: string[] = []

  requestedIds.forEach((rawId, idx) => {
    const option = getStudioEquipmentOption(rawId)
    const fallbackAssetId = resolveStudioEquipmentAssetId(rawId) ?? rawId
    const engineId = option?.engineItemId ?? fallbackAssetId
    const resolvedDefId =
      nextDefinitions[engineId] || DEFAULT_ITEM_DEFINITIONS[engineId]
        ? engineId
        : fallbackAssetId

    if (!nextDefinitions[resolvedDefId]) {
      const defaultDef = DEFAULT_ITEM_DEFINITIONS[resolvedDefId]
      if (defaultDef) {
        nextDefinitions[resolvedDefId] = defaultDef
      } else {
        nextDefinitions[resolvedDefId] = {
          id: resolvedDefId,
          name: option?.label ?? rawId,
          category: option?.slotKind === 'armor' ? 'armor' : 'weapon',
          equippableInArmorSlot: option?.slotKind === 'armor',
          slotRestriction: option?.slotKind === 'armor' ? 'body' : 'hand',
          handsRequired: option?.slotKind === 'armor' ? 0 : 1,
        }
      }
    }

    const instance: ItemInstance = {
      instanceId: `debug-equip-${characterId}-${idx}-${rawId}-${nextRevision}`,
      definitionId: resolvedDefId,
    }

    appliedLabels.push(option?.label ?? rawId)

    if (option?.slotKind === 'armor') {
      nextArmor = instance
    } else if (nextHands.length < existingInv.handCapacity) {
      nextHands.push(instance)
    }
  })

  if (requestedIds.length === 0) {
    nextArmor = null
  }

  const nextInventory = {
    ...existingInv,
    hands: nextHands,
    armor: nextArmor,
  }

  const nextState: SoloMatchState = {
    ...soloState,
    match: {
      ...soloState.match,
      revision: nextRevision,
      inventories: {
        ...soloState.match.inventories,
        [characterId]: nextInventory,
      },
      equipmentDeck: {
        ...soloState.match.equipmentDeck,
        definitions: nextDefinitions,
      },
    },
  }

  const stance = resolveStudioEquipmentStance(requestedIds)
  const stanceLabel = EQUIPMENT_STANCE_LABELS[stance]
  const message =
    requestedIds.length === 0
      ? `Mãos e armadura de ${survivorName} limpas (postura: ${stanceLabel}).`
      : `${survivorName} equipado com ${appliedLabels.join(' + ')} (postura: ${stanceLabel}).`

  return {
    ok: true,
    state: nextState,
    message,
    events: [
      {
        id: `debug-equip-ev-${nextRevision}`,
        category: 'sandbox',
        title:
          requestedIds.length === 0
            ? `Arsenal limpo: ${survivorName}`
            : `Arsenal equipado: ${survivorName}`,
        detail: message,
        survivorId: characterId,
      },
    ],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  }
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
  const [manualZoneId, setManualZoneId] = useState<ZoneId | null>(null)
  const [arsenalCharacterId, setArsenalCharacterId] = useState<string>(
    () => soloState.match.participants[0]?.characterId ?? '',
  )
  const [arsenalRightHand, setArsenalRightHand] = useState<string>('espada')
  const [arsenalLeftHand, setArsenalLeftHand] = useState<string>('')
  const [lastFeedback, setLastFeedback] = useState<string>(
    'Clique em qualquer preset ou botão abaixo para ver a ação acontecer no tabuleiro 3D.',
  )

  const scenarios = useMemo(() => listScenarioSummaries(), [])
  const match = soloState.match
  const invariants = useMemo(() => getDebugInvariants(soloState), [soloState])

  useEffect(() => {
    if (selectedZoneId && match.navigation.graph.zones[selectedZoneId]) {
      setManualZoneId(selectedZoneId)
    }
  }, [selectedZoneId, match.navigation.graph.zones])

  const allZoneIds = useMemo(
    () => Object.keys(match.navigation.graph.zones).sort(),
    [match.navigation.graph.zones],
  )

  const activeParticipant = useMemo(
    () =>
      match.participants.find(p => p.playerId === match.activePlayerId) ??
      match.participants[0] ??
      null,
    [match.participants, match.activePlayerId],
  )

  useEffect(() => {
    if (
      !arsenalCharacterId ||
      !match.participants.some((p) => p.characterId === arsenalCharacterId)
    ) {
      setArsenalCharacterId(activeParticipant?.characterId ?? match.participants[0]?.characterId ?? '')
    }
  }, [arsenalCharacterId, activeParticipant, match.participants])

  const effectiveArsenalCharacterId =
    match.participants.some((p) => p.characterId === arsenalCharacterId)
      ? arsenalCharacterId
      : activeParticipant?.characterId ?? match.participants[0]?.characterId ?? ''

  const arsenalPreviewStance = useMemo(
    () => resolveStudioEquipmentStance([arsenalRightHand, arsenalLeftHand]),
    [arsenalRightHand, arsenalLeftHand],
  )

  const activeSurvivorZoneId: ZoneId | null = useMemo(() => {
    if (!activeParticipant) return null
    return (
      match.navigation.entities[activeParticipant.characterId]?.zoneId ??
      match.characters[activeParticipant.characterId]?.zoneId ??
      null
    )
  }, [activeParticipant, match.navigation.entities, match.characters])

  const survivorLocations = useMemo(() => {
    return match.participants
      .map(p => {
        const ch = match.characters[p.characterId]
        const zoneId =
          match.navigation.entities[p.characterId]?.zoneId ?? ch?.zoneId ?? ''
        const name = match.characterDefinitions[p.characterId]?.name ?? p.displayName
        return {
          characterId: p.characterId,
          name,
          zoneId,
          alive: (ch?.health ?? 0) > 0,
          isActive: p.playerId === match.activePlayerId,
        }
      })
      .filter(s => s.zoneId !== '')
  }, [
    match.participants,
    match.characters,
    match.navigation.entities,
    match.characterDefinitions,
    match.activePlayerId,
  ])

  const zoneOptions = useMemo(() => {
    const spawnSet = new Set(match.spawnZones)
    return allZoneIds.map(zoneId => {
      const heroesHere = survivorLocations
        .filter(s => s.alive && s.zoneId === zoneId)
        .map(s => s.name)
      const enemiesHere = match.enemies.filter(e => e.health > 0 && e.zoneId === zoneId).length
      const tags: string[] = []
      if (heroesHere.length > 0) tags.push(`Heróis: ${heroesHere.join(', ')}`)
      if (spawnSet.has(zoneId)) tags.push('Spawn')
      if (enemiesHere > 0) tags.push(`${enemiesHere} zumbi(s)`)
      return {
        zoneId,
        label: tags.length > 0 ? `${zoneId} · ${tags.join(' · ')}` : zoneId,
      }
    })
  }, [allZoneIds, match.spawnZones, match.enemies, survivorLocations])

  const targetZoneId: ZoneId =
    (manualZoneId && match.navigation.graph.zones[manualZoneId] ? manualZoneId : null) ??
    (selectedZoneId && match.navigation.graph.zones[selectedZoneId] ? selectedZoneId : null) ??
    activeSurvivorZoneId ??
    soloState.spawnTokens.find(t => t.active)?.zoneId ??
    match.spawnZones[0] ??
    allZoneIds[0] ??
    ''

  const enemiesInTargetZone = useMemo(
    () => match.enemies.filter(e => e.health > 0 && e.zoneId === targetZoneId).length,
    [match.enemies, targetZoneId],
  )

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
    setManualZoneId(null)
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

  const renderQuickSpawner = (showNoiseControls: boolean) => (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>
          {showNoiseControls ? `Spawn & Ruído · ${targetZoneId}` : 'Spawn Rápido de Zumbi'}
        </h3>
        <span className={styles.miniBadge}>
          {enemiesInTargetZone} na zona
        </span>
      </div>

      <label className={styles.field}>
        Bloco / Zona de destino
        <select
          className={styles.select}
          value={targetZoneId}
          onChange={e => setManualZoneId(e.target.value)}
          aria-label="Selecionar zona de destino para spawn"
        >
          {zoneOptions.map(opt => (
            <option key={opt.zoneId} value={opt.zoneId}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <div className={styles.pillRow} role="group" aria-label="Atalhos de zona de sobreviventes">
        {survivorLocations
          .filter(s => s.alive)
          .map(s => (
            <button
              key={s.characterId}
              type="button"
              className={`${styles.pill} ${targetZoneId === s.zoneId ? styles.pillActive : ''}`}
              onClick={() => setManualZoneId(s.zoneId)}
              title={`Selecionar zona ${s.zoneId} onde está ${s.name}`}
            >
              {s.isActive ? '★ ' : ''}
              {s.name} ({s.zoneId})
            </button>
          ))}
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
          + Spawnar em {targetZoneId}
        </button>
        {activeSurvivorZoneId ? (
          <button
            type="button"
            className={styles.btnStep}
            onClick={() => {
              setManualZoneId(activeSurvivorZoneId)
              applyAndNotify(
                debugSpawnEnemy(soloState, {
                  typeId: spawnEnemyType,
                  zoneId: activeSurvivorZoneId,
                  count: spawnCount,
                }),
              )
            }}
            title={`Spawnar direto na zona ${activeSurvivorZoneId} do herói ativo para testar ataques`}
          >
            No Herói
          </button>
        ) : null}
      </div>

      <div className={styles.row}>
        <button
          type="button"
          className={styles.btnStep}
          disabled={enemiesInTargetZone === 0}
          onClick={() => applyAndNotify(debugClearEnemiesInZone(soloState, targetZoneId))}
        >
          Limpar Zumbis ({enemiesInTargetZone})
        </button>
        {showNoiseControls ? (
          <>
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
              0 Ruído
            </button>
          </>
        ) : null}
      </div>
    </div>
  )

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

              {renderQuickSpawner(false)}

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
              <div className={styles.section} data-testid="debug-arsenal-section">
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>Arsenal / Armas (3D)</h3>
                  <span className={styles.miniBadge}>
                    {EQUIPMENT_STANCE_LABELS[arsenalPreviewStance]}
                  </span>
                </div>

                <label className={styles.field}>
                  Sobrevivente
                  <select
                    className={styles.select}
                    aria-label="Selecionar sobrevivente para equipar"
                    value={effectiveArsenalCharacterId}
                    onChange={(e) => setArsenalCharacterId(e.target.value)}
                  >
                    {match.participants.map((p) => {
                      const name = match.characterDefinitions[p.characterId]?.name ?? p.displayName
                      return (
                        <option key={p.characterId} value={p.characterId}>
                          {p.playerId === match.activePlayerId ? '★ ' : ''}
                          {name}
                        </option>
                      )
                    })}
                  </select>
                </label>

                <div className={styles.pillRow} role="group" aria-label="Presets rápidos de arsenal">
                  {DEBUG_ARSENAL_QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`${styles.pill} ${
                        arsenalRightHand === preset.rightHandItemId &&
                        arsenalLeftHand === preset.leftHandItemId
                          ? styles.pillActive
                          : ''
                      }`}
                      onClick={() => {
                        setArsenalRightHand(preset.rightHandItemId)
                        setArsenalLeftHand(preset.leftHandItemId)
                        if (effectiveArsenalCharacterId) {
                          applyAndNotify(
                            applyDebugSurvivorEquipment(soloState, effectiveArsenalCharacterId, {
                              rightHandItemId: preset.rightHandItemId,
                              leftHandItemId: preset.leftHandItemId,
                            }),
                          )
                        }
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <label className={styles.field}>
                  Mão Direita / Arma Principal
                  <select
                    className={styles.select}
                    aria-label="Equipamento da mão direita no tabuleiro 3D"
                    value={arsenalRightHand}
                    onChange={(e) => setArsenalRightHand(e.target.value)}
                  >
                    <option value="">— Vazio —</option>
                    {STUDIO_EQUIPMENT_GROUPS.map((group) => (
                      <optgroup key={group.id} label={group.label}>
                        {group.options.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.label} ({eq.id})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>

                <label className={styles.field}>
                  Mão Esquerda / Escudo / Item
                  <select
                    className={styles.select}
                    aria-label="Equipamento da mão esquerda no tabuleiro 3D"
                    value={arsenalLeftHand}
                    onChange={(e) => setArsenalLeftHand(e.target.value)}
                  >
                    <option value="">— Vazio —</option>
                    {STUDIO_EQUIPMENT_GROUPS.map((group) => (
                      <optgroup key={group.id} label={group.label}>
                        {group.options.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.label} ({eq.id})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>

                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    disabled={!effectiveArsenalCharacterId}
                    data-testid="btn-debug-equip-hero"
                    onClick={() => {
                      if (!effectiveArsenalCharacterId) return
                      applyAndNotify(
                        applyDebugSurvivorEquipment(soloState, effectiveArsenalCharacterId, {
                          rightHandItemId: arsenalRightHand,
                          leftHandItemId: arsenalLeftHand,
                        }),
                      )
                    }}
                  >
                    Equipar no Herói
                  </button>
                  <button
                    type="button"
                    className={styles.btnStep}
                    disabled={!effectiveArsenalCharacterId}
                    data-testid="btn-debug-clear-hands"
                    onClick={() => {
                      if (!effectiveArsenalCharacterId) return
                      setArsenalRightHand('')
                      setArsenalLeftHand('')
                      applyAndNotify(
                        applyDebugSurvivorEquipment(soloState, effectiveArsenalCharacterId, {
                          rightHandItemId: '',
                          leftHandItemId: '',
                        }),
                      )
                    }}
                  >
                    Limpar Mãos
                  </button>
                </div>
              </div>

              {renderQuickSpawner(true)}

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
