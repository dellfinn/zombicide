export const NAVIGATION_ERROR_CODES = {
  INVALID_ZONE: 'INVALID_ZONE',
  INVALID_ENTITY: 'INVALID_ENTITY',
  INVALID_PLAYER: 'INVALID_PLAYER',
  INVALID_DOOR: 'INVALID_DOOR',
  INVALID_CONNECTION: 'INVALID_CONNECTION',
  DUPLICATE_ID: 'DUPLICATE_ID',
  NOT_ADJACENT: 'NOT_ADJACENT',
  PATH_BLOCKED: 'PATH_BLOCKED',
  DOOR_CLOSED: 'DOOR_CLOSED',
  DOOR_ALREADY_OPEN: 'DOOR_ALREADY_OPEN',
  DOOR_LOCKED: 'DOOR_LOCKED',
  INSUFFICIENT_ACTIONS: 'INSUFFICIENT_ACTIONS',
  STALE_REVISION: 'STALE_REVISION',
  DUPLICATE_COMMAND: 'DUPLICATE_COMMAND',
  UNREACHABLE_DESTINATION: 'UNREACHABLE_DESTINATION',
  SAME_ZONE: 'SAME_ZONE',
  INCONSISTENT_GRAPH: 'INCONSISTENT_GRAPH',
} as const

export type NavigationErrorCode =
  (typeof NAVIGATION_ERROR_CODES)[keyof typeof NAVIGATION_ERROR_CODES]

export interface NavigationIssue {
  readonly code: NavigationErrorCode
  readonly message: string
  readonly path?: string
}

export class NavigationError extends Error {
  readonly code: NavigationErrorCode
  readonly issues: readonly NavigationIssue[]

  constructor(
    code: NavigationErrorCode,
    message: string,
    issues: readonly NavigationIssue[] = [],
  ) {
    super(message)
    this.name = 'NavigationError'
    this.code = code
    this.issues = issues
  }
}
