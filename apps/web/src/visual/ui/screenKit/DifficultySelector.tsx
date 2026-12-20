import {
  SOLO_DIFFICULTY_META,
  type SoloDifficulty,
} from '../../../../../../packages/engine/singleplayer'
import { FiligreeCorners } from './OrnateDecor'
import styles from './screenKit.module.css'

const DIFFICULTIES: readonly SoloDifficulty[] = ['normal', 'veteran', 'nightmare']

const DIFFICULTY_SUBTITLES: Readonly<Record<SoloDifficulty, string>> = {
  normal: 'A experiência clássica de sobrevivência. Inimigos padrão.',
  veteran: '+1 reforço/onda · Inimigos mais agressivos.',
  nightmare: '+2 reforços/onda · Sem trégua, perigo mortal.',
}

export interface DifficultySelectorProps {
  readonly value: SoloDifficulty
  readonly layout?: 'vertical' | 'horizontal'
  readonly disabled?: boolean
  readonly onChange: (difficulty: SoloDifficulty) => void
}

export function DifficultySelector({
  value,
  layout = 'vertical',
  disabled = false,
  onChange,
}: DifficultySelectorProps) {
  return (
    <div
      className={
        layout === 'horizontal'
          ? styles.difficultyHorizontal
          : styles.difficultyVertical
      }
      role="radiogroup"
      aria-label="Dificuldade da Horda"
    >
      {DIFFICULTIES.map(diff => {
        const meta = SOLO_DIFFICULTY_META[diff]
        const isSelected = diff === value
        return (
          <button
            key={diff}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-pressed={isSelected}
            disabled={disabled}
            className={[
              styles.difficultyCard,
              diff === 'nightmare' ? styles.difficultyCardNightmare : '',
              isSelected ? styles.difficultyCardSelected : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => onChange(diff)}
          >
            <FiligreeCorners size="md" active={isSelected} />
            <span className={styles.difficultyLabel}>{meta.label}</span>
            {layout === 'vertical' ? (
              <span className={styles.difficultySummary}>
                {DIFFICULTY_SUBTITLES[diff] ?? meta.summary}
              </span>
            ) : (
              <span className={styles.difficultyBadge}>
                +{meta.extraSpawnsPerWave} reforço
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
