import type { HTMLAttributes, ReactNode } from 'react'
import styles from './uiKit.module.css'

export type OrnateFrameVariant = 'bronze' | 'parchment' | 'crimson' | 'arcane'
export type OrnateFramePadding = 'none' | 'sm' | 'md' | 'lg'

export interface OrnateFrameProps extends HTMLAttributes<HTMLDivElement> {
  readonly variant?: OrnateFrameVariant
  readonly padding?: OrnateFramePadding
  readonly glow?: boolean
  readonly children: ReactNode
}

const VARIANT_CLASS: Readonly<Record<OrnateFrameVariant, string>> = {
  bronze: '',
  parchment: styles.frameParchment,
  crimson: styles.frameCrimson,
  arcane: styles.frameArcane,
}

const PADDING_CLASS: Readonly<Record<OrnateFramePadding, string>> = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
}

export function OrnateFrame({
  variant = 'bronze',
  padding = 'md',
  glow = false,
  className,
  children,
  ...rest
}: OrnateFrameProps) {
  const classes = [
    styles.frame,
    VARIANT_CLASS[variant],
    PADDING_CLASS[padding],
    glow ? styles.frameGlowGold : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  )
}
