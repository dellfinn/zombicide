import type { ReactNode } from 'react'
import { OrnateFrame, type OrnateFrameVariant } from './OrnateFrame'
import styles from './uiKit.module.css'

export interface OrnatePopoverProps {
  readonly title: string
  readonly badge?: string
  readonly variant?: OrnateFrameVariant
  readonly className?: string
  readonly children: ReactNode
}

export function OrnatePopover({
  title,
  badge,
  variant = 'parchment',
  className,
  children,
}: OrnatePopoverProps) {
  return (
    <OrnateFrame
      variant={variant}
      padding="sm"
      className={className ? `${styles.popover} ${className}` : styles.popover}
    >
      <div className={styles.popoverHeader}>
        <span>{title}</span>
        {badge ? <span>{badge}</span> : null}
      </div>
      <div>{children}</div>
    </OrnateFrame>
  )
}
