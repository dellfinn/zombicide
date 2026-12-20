import tile1R from '../../../../../../references/map/tiles/BP-tile-1R.webp'
import tile2R from '../../../../../../references/map/tiles/BP-tile-2R.webp'
import tile3R from '../../../../../../references/map/tiles/BP-tile-3R.webp'
import tile4R from '../../../../../../references/map/tiles/BP-tile-4R.webp'
import tile5R from '../../../../../../references/map/tiles/BP-tile-5R.webp'
import tile6R from '../../../../../../references/map/tiles/BP-tile-6R.webp'
import tile7R from '../../../../../../references/map/tiles/BP-tile-7R.webp'
import tile8R from '../../../../../../references/map/tiles/BP-tile-8R.webp'
import tile9R from '../../../../../../references/map/tiles/BP-tile-9R.webp'
import { FiligreeCorners } from './OrnateDecor'
import styles from './screenKit.module.css'

const MISSION_THUMBS = [
  tile4R,
  tile1R,
  tile8R,
  tile2R,
  tile5R,
  tile6R,
  tile3R,
  tile7R,
  tile9R,
  tile4R,
  tile8R,
] as const

export interface MissionSelectorOption {
  readonly id: string
  readonly number: number
  readonly name: string
  readonly description: string
  readonly tileCount: number
}

export interface MissionSelectorProps {
  readonly options: readonly MissionSelectorOption[]
  readonly selectedId: string
  readonly onSelect: (option: MissionSelectorOption) => void
  readonly disabled?: boolean
  readonly ariaLabel?: string
}

export function MissionSelector({
  options,
  selectedId,
  onSelect,
  disabled = false,
  ariaLabel = 'Lista de cenários da missão',
}: MissionSelectorProps) {
  return (
    <div className={styles.missionList} role="radiogroup" aria-label={ariaLabel}>
      {options.map(mission => {
        const isSelected = mission.id === selectedId
        const thumbUrl = MISSION_THUMBS[mission.number % MISSION_THUMBS.length]
        return (
          <button
            key={mission.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled}
            className={`${styles.missionItem} ${
              isSelected ? styles.missionItemSelected : ''
            }`}
            onClick={() => onSelect(mission)}
          >
            {isSelected ? <FiligreeCorners size="sm" active /> : null}

            {isSelected ? (
              <img
                src={thumbUrl}
                alt=""
                aria-hidden="true"
                className={styles.missionThumb}
              />
            ) : null}

            <div className={styles.missionBody}>
              <div className={styles.missionTopRow}>
                <span className={styles.missionName}>
                  Missão {mission.number} · {mission.name} · {mission.tileCount} peças
                </span>
              </div>
              {isSelected ? (
                <span className={styles.missionDesc}>{mission.description}</span>
              ) : null}
            </div>
          </button>
        )
      })}
    </div>
  )
}
