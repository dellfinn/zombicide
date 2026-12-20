import styles from './screenKit.module.css'

export interface MissionSelectorOption {
  readonly id: string
  readonly number: number
  readonly name: string
  readonly tileCount: number
  readonly description: string
}

export interface MissionSelectorProps {
  readonly options: readonly MissionSelectorOption[]
  readonly selectedId: string
  readonly disabled?: boolean
  readonly onSelect: (option: MissionSelectorOption) => void
}

export function MissionSelector({
  options,
  selectedId,
  disabled = false,
  onSelect,
}: MissionSelectorProps) {
  return (
    <div className={styles.missionList} role="listbox" aria-label="Cenários da missão">
      {options.map(option => {
        const isSelected = option.id === selectedId
        return (
          <button
            key={option.id}
            type="button"
            role="option"
            aria-selected={isSelected}
            aria-pressed={isSelected}
            disabled={disabled}
            className={`${styles.missionItem} ${isSelected ? styles.missionItemSelected : ''}`}
            onClick={() => onSelect(option)}
          >
            <div className={styles.missionTopRow}>
              <span className={styles.missionName}>
                Missão {option.number} · {option.name}
              </span>
              <span className={styles.missionTag}>{option.tileCount} peças</span>
            </div>
            <span className={styles.missionDesc}>{option.description}</span>
          </button>
        )
      })}
    </div>
  )
}
