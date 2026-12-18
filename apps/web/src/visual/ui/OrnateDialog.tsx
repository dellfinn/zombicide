import { useEffect, type ReactNode } from 'react'
import { X } from '../icons'
import { OrnateFrame, type OrnateFrameVariant } from './OrnateFrame'
import styles from './uiKit.module.css'

export interface OrnateDialogProps {
  readonly isOpen: boolean
  readonly title: string
  readonly subtitle?: string
  readonly icon?: ReactNode
  readonly variant?: OrnateFrameVariant
  readonly onClose: () => void
  readonly footer?: ReactNode
  readonly children: ReactNode
}

export function OrnateDialog({
  isOpen,
  title,
  subtitle,
  icon,
  variant = 'bronze',
  onClose,
  footer,
  children,
}: OrnateDialogProps) {
  useEffect(() => {
    if (!isOpen) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className={styles.dialogBackdrop}
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <OrnateFrame
        variant={variant}
        padding="lg"
        glow={variant === 'bronze'}
        className={styles.dialogBox}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className={styles.dialogHeader}>
          <div className={styles.dialogTitleRow}>
            {icon}
            <div>
              <h2 className={styles.dialogTitle}>{title}</h2>
              {subtitle ? <p className={styles.dialogSubtitle}>{subtitle}</p> : null}
            </div>
          </div>
          <button
            type="button"
            className={styles.dialogClose}
            onClick={onClose}
            aria-label="Fechar janela"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div>{children}</div>

        {footer ? <div className={styles.dialogFooter}>{footer}</div> : null}
      </OrnateFrame>
    </div>
  )
}
