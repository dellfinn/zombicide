import { useMemo, useState, type CSSProperties } from 'react'
import {
  Flame,
  Map as MapIcon,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Trash2,
  User,
  Users,
} from 'lucide-react'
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
import { getSurvivorCardAsset } from '../hud/survivorCardAssets'
import { DEFAULT_CHARACTERS } from '../lobby/lobbyRules'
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
}

const DIFFICULTIES: readonly SoloDifficulty[] = ['normal', 'veteran', 'nightmare']

export function SinglePlayerSetup({
  initialScenarioNumber = 4,
  savedMatch = null,
  onStartSolo,
  onResumeSaved,
  onDiscardSaved,
  onOpenMultiplayer,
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

  const activeScenario =
    scenarios.find(s => s.number === scenarioNumber) ?? scenarios[0]

  const activeDifficultyMeta = SOLO_DIFFICULTY_META[difficulty]

  function handleStart(): void {
    onStartSolo({
      scenarioId: scenarioNumber,
      characterIds: selectedCharacterIds,
      difficulty,
      seed: Date.now() % 1_000_000,
    })
  }

  return (
    <div className={styles.container}>
      <section className={styles.heroCard} aria-label="Configuração do Modo Single Player">
        <div className={styles.heroHeader}>
          <div className={styles.brandGroup}>
            <User size={32} className={styles.brandIcon} aria-hidden="true" />
            <div>
              <span className={styles.eyebrow}>Modo Single Player</span>
              <h2 className={styles.title}>Campanha Solo Offline</h2>
              <p className={styles.subtitle}>
                Controle de 1 a 6 sobreviventes no seu ritmo, sem precisar de sala ou outros jogadores.
              </p>
            </div>
          </div>

          {onOpenMultiplayer ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onOpenMultiplayer}
            >
              <Users size={16} aria-hidden="true" />
              Ir para Multiplayer
            </button>
          ) : null}
        </div>
      </section>

      {savedMatch && onResumeSaved ? (
        <section className={styles.resumeCard} aria-label="Partida solo salva">
          <div className={styles.resumeInfo}>
            <h3 className={styles.resumeTitle}>
              <RotateCcw size={17} color="#f5d484" aria-hidden="true" />
              Partida Solo em Andamento
            </h3>
            <p className={styles.resumeMeta}>
              {savedMatch.state.match.missionDefinition.name} · Rodada {savedMatch.state.match.round} ·{' '}
              {savedMatch.state.match.participants.length} sobrevivente(s) · Dificuldade{' '}
              {SOLO_DIFFICULTY_META[savedMatch.state.difficulty].label}
            </p>
          </div>
          <div className={styles.resumeActions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={onResumeSaved}
            >
              <Play size={16} aria-hidden="true" />
              Continuar Partida
            </button>
            {onDiscardSaved ? (
              <button
                type="button"
                className={styles.dangerButton}
                onClick={onDiscardSaved}
              >
                <Trash2 size={15} aria-hidden="true" />
                Descartar
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={styles.panel} aria-label="Escolher sobreviventes do esquadrão">
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>
            <Shield size={18} color="#f1cc83" aria-hidden="true" />
            Escolha seus Sobreviventes ({selectedCharacterIds.length}/6)
          </h3>
          <span className={styles.panelMeta}>
            Você controla todos os sobreviventes selecionados em sequência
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
                className={`${styles.presetButton} ${isExactMatch ? styles.presetButtonActive : ''}`}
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
            const asset = getSurvivorCardAsset(char.id, idx)
            const startingWeapons = char.startingItemIds
              .map(id => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
              .join(', ')
            const blueSkill = char.skills.find(s => s.unlockAt === 'blue')

            const cardStyle = asset
              ? ({ '--peg-color': asset.pegColor } as CSSProperties)
              : undefined

            return (
              <button
                key={char.id}
                type="button"
                className={`${styles.characterCard} ${
                  isSelected ? styles.characterCardSelected : ''
                }`}
                style={cardStyle}
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedCharacterIds(prev =>
                    toggleSoloCharacterSelection(prev, char.id, 6),
                  )
                }
              >
                {asset ? (
                  <img
                    src={asset.portraitUrl}
                    alt={char.name}
                    className={styles.avatar}
                  />
                ) : null}

                <div className={styles.characterBody}>
                  <div className={styles.characterHeader}>
                    <span className={styles.characterName}>{char.name}</span>
                  </div>
                  <span className={styles.characterRole}>
                    {roleByCharId.get(char.id) ?? 'Sobrevivente'}
                  </span>
                  <span className={styles.characterWeapon}>
                    Início: {startingWeapons}
                  </span>
                  {blueSkill ? (
                    <span className={styles.characterSkill}>
                      Azul: {blueSkill.name}
                    </span>
                  ) : null}
                </div>

                {isSelected ? (
                  <span className={styles.orderBadge} title={`Turno #${orderIdx + 1}`}>
                    #{orderIdx + 1}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </section>

      <div className={styles.twoColGrid}>
        <section className={styles.panel} aria-label="Escolher cenário da missão">
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>
              <MapIcon size={18} color="#f1cc83" aria-hidden="true" />
              Cenário da Missão (0 a 4)
            </h3>
            <span className={styles.panelMeta}>{scenarios.length} missões disponíveis</span>
          </div>

          <div className={styles.scenarioList}>
            {scenarios.map(scenario => {
              const isSelected = scenario.number === scenarioNumber
              return (
                <button
                  key={scenario.id}
                  type="button"
                  className={`${styles.optionCard} ${
                    isSelected ? styles.optionCardSelected : ''
                  }`}
                  aria-pressed={isSelected}
                  onClick={() => setScenarioNumber(scenario.number)}
                >
                  <div className={styles.optionTop}>
                    <span className={styles.optionTag}>
                      Missão {scenario.number} · {scenario.tileCount} peças
                    </span>
                  </div>
                  <span className={styles.optionTitle}>{scenario.name}</span>
                  <span className={styles.optionDesc}>{scenario.description}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section className={styles.panel} aria-label="Escolher dificuldade">
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>
              <Skull size={18} color="#f1cc83" aria-hidden="true" />
              Dificuldade da Horda
            </h3>
            <span className={styles.panelMeta}>Ajusta ondas e pressão</span>
          </div>

          <div className={styles.difficultyList}>
            {DIFFICULTIES.map(diff => {
              const meta = SOLO_DIFFICULTY_META[diff]
              const isSelected = diff === difficulty
              return (
                <button
                  key={diff}
                  type="button"
                  className={`${styles.optionCard} ${
                    isSelected ? styles.optionCardSelected : ''
                  }`}
                  aria-pressed={isSelected}
                  onClick={() => setDifficulty(diff)}
                >
                  <div className={styles.optionTop}>
                    <span className={styles.optionTitle}>{meta.label}</span>
                    <span className={styles.optionTag}>
                      <Flame size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} aria-hidden="true" />
                      +{meta.extraSpawnsPerWave} reforço/onda
                    </span>
                  </div>
                  <span className={styles.optionDesc}>{meta.summary}</span>
                </button>
              )
            })}
          </div>
        </section>
      </div>

      <footer className={styles.footerBar}>
        <p className={styles.footerSummary}>
          <strong>{selectedCharacterIds.length} sobrevivente(s)</strong> · Missão{' '}
          <strong>
            {activeScenario.number} ({activeScenario.name})
          </strong>{' '}
          · Dificuldade <strong>{activeDifficultyMeta.label}</strong>
        </p>

        <div className={styles.footerActions}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={handleStart}
          >
            <Play size={17} aria-hidden="true" />
            Iniciar Partida Solo
          </button>
        </div>
      </footer>
    </div>
  )
}
