import type { ReactNode } from 'react'
import styles from './screenKit.module.css'

export interface OrnateTabItem<T extends string = string> {
  readonly id: T
  readonly label: string
  readonly icon?: ReactNode
  readonly badge?: string | number
}

export interface OrnateTabsProps<T extends string = string> {
  readonly tabs: readonly OrnateTabItem<T>[]
  readonly activeId: T
  readonly onChange: (id: T) => void
  readonly ariaLabel?: string
  readonly fullWidth?: boolean
  readonly className?: string
}

export function OrnateTabs<T extends string = string>({
  tabs,
  activeId,
  onChange,
  ariaLabel = 'Abas de navegação',
  fullWidth = false,
  className,
}: OrnateTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={[
        fullWidth ? styles.tabListFull : styles.tabList,
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {tabs.map(tab => {
        const isActive = tab.id === activeId
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`${styles.tabButton} ${isActive ? styles.tabButtonActive : ''}`}
            onClick={() => onChange(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined ? (
              <span className={styles.tabBadge}>{tab.badge}</span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
