import { useMemo, useState } from 'react'
import {
  Map as MapIcon,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Trash2,
  Users,
} from '../icons'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  listScenarioSummaries,
  type ScenarioNumber,
} from '../../../../../packages/engine/scenarios'
import {
  SOLO_DIFFICULTY_META,
  type SoloDifficulty,
  type SoloMatchConfig,
} from '../../../../../packages/engine/singleplayer'
import { DEFAULT_CHARACTERS } from '../lobby/lobbyRules'
import {
  DifficultySelector,
  MissionSelector,
  ScreenBackdrop,
  SurvivorSelectCard,
  screenKitStyles,
} from '../ui/screenKit'
import {
  SOLO_PARTY_PRESETS,
  toggleSoloCharacterSelection,
  type SavedSoloMatchSummary,
} from './soloStorage'
import styles from './SinglePlayerSetup.module.css'

export interface SinglePlayerSetupProps {
  readonly initialScenarioNumber?: ScenarioNumber
  readonly savedMatch?: SavedSoloMatchSummary | null
  readonly onStartSolo: (config: SoloMatchConfig) => void
  readonly onResumeSaved?: () => void
  readonly onDiscardSaved?: () => void
  readonly onOpenMultiplayer?: () => void
  readonly onBackHome?: () => void
}

export function SinglePlayerSetup({
  initialScenarioNumber = 4,
  savedMatch = null,
  onStartSolo,
  onResumeSaved,
  onDiscardSaved,
  onOpenMultiplayer,
  onBackHome,
}: SinglePlayerSetupProps) {
  const scenarios = useMemo(() => listScenarioSummaries(), [])
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<readonly string[]>([
    'clovis',
    'nelly',
    'baldric',
  ])
  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(initialScenarioNumber)
  const [difficulty, setDifficulty] = useState<SoloDifficulty>('normal')

  const roleByCharId = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of DEFAULT_CHARACTERS) {
      map.set(c.id, c.role)
    }
    return map
  }, [])

  const missionOptions = useMemo(
    () =>
      scenarios.map(s => ({
        id: String(s.number),
        number: s.number,
        name: s.name,
        tileCount: s.tileCount,
        description: s.description,
      })),
    [scenarios],
  )

  const activeScenario =
    scenarios.find(s => s.number === scenarioNumber) ?? scenarios[0]

  const activeDifficultyMeta = SOLO_DIFFICULTY_META[difficulty]

  const selectedNames = useMemo(
    () =>
      selectedCharacterIds
        .map(id => DEFAULT_CHARACTER_CATALOG.find(c => c.id === id)?.name ?? id)
        .join(', '),
    [selectedCharacterIds],
  )

  function handleStart(): void {
    onStartSolo({
      scenarioId: scenarioNumber,
      characterIds: selectedCharacterIds,
      difficulty,
      seed: Date.now() % 1_000_000,
    })
  }

  return (
    <ScreenBackdrop
      title="Campanha Solo Offline"
      eyebrow="Vigília de Cinzas"
      backLabel="Home"
      onBack={onBackHome}
      headerRight={
        onOpenMultiplayer ? (
          <button
            type="button"
            className={screenKitStyles.btnSecondary}
            onClick={onOpenMultiplayer}
          >
            <Users size={15} aria-hidden="true" />
            Multiplayer
          </button>
        ) : null
      }
    >
      {savedMatch && onResumeSaved ? (
        <section className={styles.resumeStrip} aria-label="Partida solo salva">
          <div className={styles.resumeInfo}>
            <h2 className={styles.resumeTitle}>
              <RotateCcw size={16} color="#f5d484" aria-hidden="true" />
              Partida Solo em Andamento
            </h2>
            <p className={styles.resumeMeta}>
              {savedMatch.state.match.missionDefinition.name} · Rodada{' '}
              {savedMatch.state.match.round} ·{' '}
              {savedMatch.state.match.participants.length} sobrevivente(s) · Dificuldade{' '}
              {SOLO_DIFFICULTY_META[savedMatch.state.difficulty].label}
            </p>
          </div>
          <div className={styles.resumeActions}>
            <button
              type="button"
              className={screenKitStyles.btnGold}
              onClick={onResumeSaved}
            >
              <Play size={15} aria-hidden="true" />
              Continuar Partida
            </button>
            {onDiscardSaved ? (
              <button
                type="button"
                className={screenKitStyles.btnDanger}
                onClick={onDiscardSaved}
              >
                <Trash2 size={14} aria-hidden="true" />
                Descartar
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={screenKitStyles.panel} aria-label="Escolher sobreviventes do esquadrão">
        <div className={screenKitStyles.panelHeader}>
          <h2 className={screenKitStyles.panelTitle}>
            <Shield size={16} color="#f1cc83" aria-hidden="true" />
            Escolha seus Sobreviventes ({selectedCharacterIds.length}/6)
          </h2>
          <span className={screenKitStyles.panelMeta}>
            Ordem dos turnos definida pela numeração (#1 a #6)
          </span>
        </div>

        <div className={styles.presetRow} role="group" aria-label="Formações rápidas">
          {SOLO_PARTY_PRESETS.map(preset => {
            const isExactMatch =
              preset.characterIds.length === selectedCharacterIds.length &&
              preset.characterIds.every((id, i) => selectedCharacterIds[i] === id)
            return (
              <button
                key={preset.id}
                type="button"
                className={`${styles.presetButton} ${
                  isExactMatch ? styles.presetButtonActive : ''
                }`}
                onClick={() => setSelectedCharacterIds(preset.characterIds)}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        <div className={styles.characterGrid}>
          {DEFAULT_CHARACTER_CATALOG.map((char, idx) => {
            const orderIdx = selectedCharacterIds.indexOf(char.id)
            const isSelected = orderIdx !== -1
            const startingWeapons = char.startingItemIds
              .map(id => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
              .join(', ')
            const blueSkill = char.skills.find(s => s.unlockAt === 'blue')

            return (
              <SurvivorSelectCard
                key={char.id}
                characterId={char.id}
                index={idx}
                name={char.name}
                role={roleByCharId.get(char.id) ?? 'Sobrevivente'}
                startingWeapon={startingWeapons}
                blueSkill={blueSkill?.name}
                selected={isSelected}
                orderNumber={isSelected ? orderIdx + 1 : null}
                onClick={() =>
                  setSelectedCharacterIds(prev =>
                    toggleSoloCharacterSelection(prev, char.id, 6),
                  )
                }
              />
            )
          })}
        </div>
      </section>

      <div className={styles.twoColGrid}>
        <section className={screenKitStyles.panel} aria-label="Escolher cenário da missão">
          <div className={screenKitStyles.panelHeader}>
            <h2 className={screenKitStyles.panelTitle}>
              <MapIcon size={16} color="#f1cc83" aria-hidden="true" />
              Cenário da Missão (0 a 10)
            </h2>
            <span className={screenKitStyles.panelMeta}>
              {scenarios.length} missões disponíveis
            </span>
          </div>

          <MissionSelector
            options={missionOptions}
            selectedId={String(scenarioNumber)}
            onSelect={opt => setScenarioNumber(opt.number as ScenarioNumber)}
          />
        </section>

        <section className={screenKitStyles.panel} aria-label="Escolher dificuldade">
          <div className={screenKitStyles.panelHeader}>
            <h2 className={screenKitStyles.panelTitle}>
              <Skull size={16} color="#f1cc83" aria-hidden="true" />
              Dificuldade da Horda
            </h2>
            <span className={screenKitStyles.panelMeta}>Ajusta ondas e pressão</span>
          </div>

          <DifficultySelector value={difficulty} onChange={setDifficulty} />
        </section>
      </div>

      <footer className={screenKitStyles.footerBar}>
        <p className={screenKitStyles.footerSummary}>
          Sobreviventes: <strong>{selectedNames}</strong> · Missão:{' '}
          <strong>
            {activeScenario.name} (Missão {activeScenario.number})
          </strong>{' '}
          · Dificuldade: <strong>{activeDifficultyMeta.label}</strong>
        </p>

        <div className={screenKitStyles.footerActions}>
          <button
            type="button"
            className={screenKitStyles.btnGold}
            onClick={handleStart}
          >
            <Play size={16} aria-hidden="true" />
            Iniciar Partida Solo
          </button>
        </div>
      </footer>
    </ScreenBackdrop>
  )
}
