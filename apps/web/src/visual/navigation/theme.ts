import type {
  AccessibilityCue,
  DoorState,
  NavigationTheme,
  NavigationVisualRole,
  PartialNavigationTheme,
} from './types.ts'

/**
 * Tema visual padrão de navegação (estética medieval sombria de alto contraste):
 * - Verde: destino permitido
 * - Vermelho: bloqueio / alvo / recusa
 * - Amarelo: interação / porta
 * - Azul: seleção ativa
 * - Branco: inspeção / hover
 */
export const DEFAULT_NAVIGATION_THEME: NavigationTheme = {
  colors: {
    allowed: '#3fa35b',
    blocked: '#d64545',
    interaction: '#e8b931',
    selected: '#3b82f6',
    inspect: '#f5f2eb',
    neutral: '#5a5246',
    path: '#58c477',
    range: '#60a5fa',
    losClear: '#7dd3fc',
    losBlocked: '#ef4444',
    textPrimary: '#f7f1e3',
    panelBg: 'rgba(20, 16, 13, 0.92)',
    panelBorder: '#8a6b3e',
  },
  opacity: {
    zoneFill: 0.24,
    zoneFillHover: 0.34,
    zoneFillSelected: 0.38,
    pattern: 0.55,
    border: 0.92,
    path: 0.92,
    los: 0.88,
  },
  showAccessibilitySymbols: true,
  showAccessibilityPatterns: true,
}

const ROLE_CUES: Readonly<Record<NavigationVisualRole, AccessibilityCue>> = {
  neutral: {
    symbol: 'none',
    glyph: '',
    pattern: 'solid',
    ariaLabel: 'Zona neutra',
  },
  allowed: {
    symbol: 'check',
    glyph: '✓',
    pattern: 'diagonal-stripes',
    ariaLabel: 'Destino permitido',
  },
  blocked: {
    symbol: 'cross',
    glyph: '✕',
    pattern: 'crosshatch',
    ariaLabel: 'Zona bloqueada ou obstáculo',
  },
  interaction: {
    symbol: 'gate',
    glyph: '⊞',
    pattern: 'dashed-border',
    ariaLabel: 'Interação disponível',
  },
  selected: {
    symbol: 'diamond',
    glyph: '◆',
    pattern: 'double-border',
    ariaLabel: 'Zona selecionada',
  },
  inspect: {
    symbol: 'ring',
    glyph: '○',
    pattern: 'dotted-border',
    ariaLabel: 'Zona em inspeção',
  },
  path: {
    symbol: 'chevron',
    glyph: '»',
    pattern: 'step-nodes',
    ariaLabel: 'Rota planejada',
  },
  range: {
    symbol: 'bullseye',
    glyph: '◎',
    pattern: 'radial-ring',
    ariaLabel: 'Dentro do alcance',
  },
  'los-clear': {
    symbol: 'eye',
    glyph: '◉',
    pattern: 'solid-beam',
    ariaLabel: 'Linha de visão livre',
  },
  'los-blocked': {
    symbol: 'eye-off',
    glyph: '⊗',
    pattern: 'broken-beam',
    ariaLabel: 'Linha de visão bloqueada',
  },
}

const DOOR_CUES: Readonly<Record<DoorState, AccessibilityCue>> = {
  closed: {
    symbol: 'gate',
    glyph: '⊞',
    pattern: 'dashed-border',
    ariaLabel: 'Porta fechada — clique para abrir',
  },
  locked: {
    symbol: 'lock',
    glyph: '⊘',
    pattern: 'crosshatch',
    ariaLabel: 'Porta trancada',
  },
  open: {
    symbol: 'arch',
    glyph: '⊔',
    pattern: 'solid',
    ariaLabel: 'Porta aberta',
  },
}

/**
 * Mescla overrides parciais de tema sem mutar o tema base.
 */
export function mergeNavigationTheme(
  overrides?: PartialNavigationTheme,
  base: NavigationTheme = DEFAULT_NAVIGATION_THEME,
): NavigationTheme {
  if (!overrides) return base
  return {
    colors: {
      ...base.colors,
      ...overrides.colors,
    },
    opacity: {
      ...base.opacity,
      ...overrides.opacity,
    },
    showAccessibilitySymbols:
      overrides.showAccessibilitySymbols ?? base.showAccessibilitySymbols,
    showAccessibilityPatterns:
      overrides.showAccessibilityPatterns ?? base.showAccessibilityPatterns,
  }
}

/**
 * Retorna o símbolo, glifo, padrão visual e rótulo acessível de um papel de navegação.
 */
export function getAccessibilityCue(role: NavigationVisualRole): AccessibilityCue {
  return ROLE_CUES[role]
}

/**
 * Retorna o símbolo e rótulo acessível de uma porta segundo seu estado.
 */
export function getDoorAccessibilityCue(state: DoorState): AccessibilityCue {
  return DOOR_CUES[state]
}

/**
 * Resolve a cor do tema correspondente a um papel visual de navegação.
 */
export function resolveRoleColor(
  role: NavigationVisualRole,
  theme: NavigationTheme = DEFAULT_NAVIGATION_THEME,
): string {
  switch (role) {
    case 'allowed':
      return theme.colors.allowed
    case 'blocked':
      return theme.colors.blocked
    case 'interaction':
      return theme.colors.interaction
    case 'selected':
      return theme.colors.selected
    case 'inspect':
      return theme.colors.inspect
    case 'path':
      return theme.colors.path
    case 'range':
      return theme.colors.range
    case 'los-clear':
      return theme.colors.losClear
    case 'los-blocked':
      return theme.colors.losBlocked
    case 'neutral':
      return theme.colors.neutral
  }
}
