import type {
  AccessibilityCue,
  DoorId,
  EntityId,
  MoveNavigationIntent,
  NavigationIntent,
  NavigationIntentEmitter,
  NavigationRejectionFeedback,
  NavigationRejectionInput,
  NavigationTheme,
  OpenDoorNavigationIntent,
  PlayerId,
  RejectionExplainer,
  ZoneId,
} from './types.ts'

const DEFAULT_REJECTION_MESSAGES: Readonly<Record<string, string>> = {
  DOOR_CLOSED: 'A porta está fechada. Abra o portão antes de atravessar.',
  DOOR_LOCKED: 'Esta porta está trancada.',
  PATH_BLOCKED: 'Passagem bloqueada por parede ou obstáculo.',
  NOT_ADJACENT: 'Destino não é adjacente à zona atual.',
  INSUFFICIENT_ACTIONS: 'Saldo de ações insuficiente para executar esta ação.',
  INVALID_PLAYER: 'Ação fora do turno ou entidade controlada por outro jogador.',
  UNREACHABLE_DESTINATION: 'Destino inacessível a partir da zona atual.',
  SAME_ZONE: 'A entidade já está na zona selecionada.',
  DOOR_ALREADY_OPEN: 'Esta porta já está aberta.',
  OUT_OF_RANGE: 'Alvo fora do alcance da arma equipada.',
  NO_LINE_OF_SIGHT: 'Sem linha de visão até o alvo.',
}

const DEFAULT_BLOCKED_COLOR = '#d64545'
const DEFAULT_INTERACTION_COLOR = '#e8b931'

function defaultExplainRejection(
  code: string | undefined,
  fallback = 'Ação não permitida no estado atual.',
): string {
  if (!code) return fallback
  return DEFAULT_REJECTION_MESSAGES[code] ?? fallback
}

function cueForRejectionCode(code: string | undefined): AccessibilityCue {
  if (code === 'DOOR_CLOSED') {
    return {
      symbol: 'gate',
      glyph: '⊞',
      pattern: 'dashed-border',
      ariaLabel: 'Porta fechada',
    }
  }
  if (code === 'DOOR_LOCKED') {
    return {
      symbol: 'lock',
      glyph: '⊘',
      pattern: 'crosshatch',
      ariaLabel: 'Porta trancada',
    }
  }
  return {
    symbol: 'cross',
    glyph: '✕',
    pattern: 'crosshatch',
    ariaLabel: 'Movimento recusado',
  }
}

/**
 * Converte uma recusa de comando do motor/servidor em feedback visual e textual acessível.
 * Aceita `explainCommandRejection` de `packages/engine/view/` para reutilização direta.
 */
export function createRejectionFeedback(
  rejection: NavigationRejectionInput,
  options?: {
    readonly explainRejection?: RejectionExplainer
    readonly theme?: NavigationTheme
  },
): NavigationRejectionFeedback {
  const explainer = options?.explainRejection ?? defaultExplainRejection
  const message = explainer(rejection.code, rejection.fallbackMessage)
  const code = rejection.code ?? 'UNKNOWN_REJECTION'
  const cue = cueForRejectionCode(rejection.code)
  const color =
    rejection.code === 'DOOR_CLOSED'
      ? (options?.theme?.colors.interaction ?? DEFAULT_INTERACTION_COLOR)
      : (options?.theme?.colors.blocked ?? DEFAULT_BLOCKED_COLOR)

  return {
    code,
    message,
    color,
    cue,
    entityId: rejection.entityId,
    targetZoneId: rejection.targetZoneId,
    doorId: rejection.doorId,
    commandId: rejection.commandId,
    timestamp: rejection.timestamp ?? Date.now(),
    ariaLive: 'assertive',
  }
}

export interface NavigationIntentControllerOptions {
  readonly emitter: NavigationIntentEmitter
  readonly explainRejection?: RejectionExplainer
  readonly theme?: NavigationTheme
  readonly now?: () => number
  readonly createCommandId?: (kind: NavigationIntent['kind'], seq: number) => string
}

export interface NavigationIntentController {
  requestMove(
    entityId: EntityId,
    targetZoneId: ZoneId,
    playerId: PlayerId,
  ): MoveNavigationIntent
  requestOpenDoor(
    entityId: EntityId,
    doorId: DoorId,
    playerId: PlayerId,
  ): OpenDoorNavigationIntent
  acknowledgeCommand(commandId: string): void
  handleRejection(rejection: NavigationRejectionInput): NavigationRejectionFeedback
  getPendingIntents(): readonly NavigationIntent[]
  getLastRejection(): NavigationRejectionFeedback | null
  clearLastRejection(): void
}

/**
 * Controlador de intenções multiplayer sem estado global mutável.
 * Emite intenções tipadas (`move` e `open_door`) sem jamais mutar a posição definitiva local.
 */
export function createNavigationIntentController(
  options: NavigationIntentControllerOptions,
): NavigationIntentController {
  let sequence = 0
  const pending = new Map<string, NavigationIntent>()
  let lastRejection: NavigationRejectionFeedback | null = null

  const now = options.now ?? (() => Date.now())
  const makeId =
    options.createCommandId ??
    ((kind: NavigationIntent['kind'], seq: number) => `nav_${kind}_${seq}`)

  return {
    requestMove(entityId, targetZoneId, playerId) {
      sequence += 1
      const intent: MoveNavigationIntent = {
        kind: 'move',
        commandId: makeId('move', sequence),
        entityId,
        targetZoneId,
        playerId,
        issuedAt: now(),
      }
      pending.set(intent.commandId, intent)
      lastRejection = null
      void options.emitter.emit(intent)
      return intent
    },

    requestOpenDoor(entityId, doorId, playerId) {
      sequence += 1
      const intent: OpenDoorNavigationIntent = {
        kind: 'open_door',
        commandId: makeId('open_door', sequence),
        entityId,
        doorId,
        playerId,
        issuedAt: now(),
      }
      pending.set(intent.commandId, intent)
      lastRejection = null
      void options.emitter.emit(intent)
      return intent
    },

    acknowledgeCommand(commandId) {
      pending.delete(commandId)
    },

    handleRejection(rejection) {
      if (rejection.commandId) {
        pending.delete(rejection.commandId)
      }
      const feedback = createRejectionFeedback(
        {
          ...rejection,
          timestamp: rejection.timestamp ?? now(),
        },
        {
          explainRejection: options.explainRejection,
          theme: options.theme,
        },
      )
      lastRejection = feedback
      return feedback
    },

    getPendingIntents() {
      return [...pending.values()]
    },

    getLastRejection() {
      return lastRejection
    },

    clearLastRejection() {
      lastRejection = null
    },
  }
}
