import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

export interface PlayerSession {
  readonly roomCode: string
  readonly playerId: string
  readonly sessionToken: string
  playerName: string
  socketId: string | null
  connected: boolean
  lastSeenAt: number
}

export interface SessionManagerOptions {
  readonly now?: () => number
  readonly idleTtlMs?: number
  readonly sessionSecret?: string
  readonly idGenerator?: () => string
  readonly tokenGenerator?: (roomCode: string, playerId: string) => string
}

export interface RegisterSessionInput {
  readonly roomCode: string
  readonly playerName: string
  readonly socketId: string
  readonly sessionToken?: string
}

export interface RegisterSessionResult {
  readonly session: PlayerSession
  readonly reconnected: boolean
}

const DEFAULT_IDLE_TTL_MS = 30 * 60 * 1000
const DEFAULT_SESSION_SECRET = 'vigilia-multiplayer-session-v1'
const TOKEN_PREFIX = 'v1'

function roomPlayerKey(roomCode: string, playerId: string): string {
  return `${roomCode}:${playerId}`
}

function roomTokenKey(roomCode: string, token: string): string {
  return `${roomCode}:${token}`
}

export class SessionManager {
  private readonly now: () => number
  private readonly idleTtlMs: number
  private readonly sessionSecret: string
  private readonly idGenerator: () => string
  private readonly customTokenGenerator?: (roomCode: string, playerId: string) => string

  private readonly bySocketId = new Map<string, PlayerSession>()
  private readonly byRoomToken = new Map<string, PlayerSession>()
  private readonly byRoomPlayer = new Map<string, PlayerSession>()
  private readonly roomSessions = new Map<string, Set<PlayerSession>>()

  constructor(options: SessionManagerOptions = {}) {
    this.now = options.now ?? (() => Date.now())
    this.idleTtlMs = options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS
    this.sessionSecret = options.sessionSecret ?? DEFAULT_SESSION_SECRET
    this.idGenerator = options.idGenerator ?? (() => `p_${randomUUID()}`)
    this.customTokenGenerator = options.tokenGenerator
  }

  private signToken(roomCode: string, playerId: string, nonce: string): string {
    return createHmac('sha256', this.sessionSecret)
      .update(`${TOKEN_PREFIX}.${roomCode}.${playerId}.${nonce}`)
      .digest('hex')
  }

  private createToken(roomCode: string, playerId: string): string {
    if (this.customTokenGenerator) {
      return this.customTokenGenerator(roomCode, playerId)
    }
    const nonce = randomBytes(12).toString('hex')
    const sig = this.signToken(roomCode, playerId, nonce)
    return `${TOKEN_PREFIX}.${playerId}.${nonce}.${sig}`
  }

  /**
   * Valida assinatura HMAC de um sessionToken para permitir reconexão segura
   * mesmo após reinício do servidor (quando a sala foi restaurada do disco).
   */
  verifyTokenForRoom(roomCode: string, sessionToken: string): string | null {
    const parts = sessionToken.split('.')
    if (parts.length !== 4) return null
    const [prefix, playerId, nonce, signature] = parts
    if (prefix !== TOKEN_PREFIX || !playerId || !nonce || !signature) return null

    const expected = this.signToken(roomCode, playerId, nonce)
    const sigBuf = Buffer.from(signature, 'utf8')
    const expBuf = Buffer.from(expected, 'utf8')
    if (sigBuf.length !== expBuf.length) return null
    if (!timingSafeEqual(sigBuf, expBuf)) return null
    return playerId
  }

  private indexSession(session: PlayerSession): void {
    this.byRoomPlayer.set(roomPlayerKey(session.roomCode, session.playerId), session)
    this.byRoomToken.set(roomTokenKey(session.roomCode, session.sessionToken), session)
    if (session.socketId) {
      this.bySocketId.set(session.socketId, session)
    }
    let set = this.roomSessions.get(session.roomCode)
    if (!set) {
      set = new Set<PlayerSession>()
      this.roomSessions.set(session.roomCode, set)
    }
    set.add(session)
  }

  private rebindSocket(session: PlayerSession, socketId: string, playerName: string): PlayerSession {
    if (session.socketId && session.socketId !== socketId) {
      this.bySocketId.delete(session.socketId)
    }
    const previousOnSocket = this.bySocketId.get(socketId)
    if (previousOnSocket && previousOnSocket !== session) {
      previousOnSocket.socketId = null
      previousOnSocket.connected = false
      previousOnSocket.lastSeenAt = this.now()
    }

    session.socketId = socketId
    session.connected = true
    session.lastSeenAt = this.now()
    if (playerName.trim().length > 0) {
      session.playerName = playerName.trim()
    }
    this.bySocketId.set(socketId, session)
    return session
  }

  registerOrReconnect(input: RegisterSessionInput): RegisterSessionResult {
    const cleanName = input.playerName.trim()

    if (input.sessionToken) {
      const existingByToken = this.byRoomToken.get(
        roomTokenKey(input.roomCode, input.sessionToken),
      )
      if (existingByToken) {
        return {
          session: this.rebindSocket(existingByToken, input.socketId, cleanName),
          reconnected: true,
        }
      }

      const verifiedPlayerId = this.verifyTokenForRoom(input.roomCode, input.sessionToken)
      if (verifiedPlayerId) {
        const restored = this.byRoomPlayer.get(
          roomPlayerKey(input.roomCode, verifiedPlayerId),
        )
        if (restored) {
          this.byRoomToken.delete(roomTokenKey(restored.roomCode, restored.sessionToken))
          const rebound: PlayerSession = {
            roomCode: restored.roomCode,
            playerId: restored.playerId,
            sessionToken: input.sessionToken,
            playerName: cleanName || restored.playerName,
            socketId: input.socketId,
            connected: true,
            lastSeenAt: this.now(),
          }
          const set = this.roomSessions.get(restored.roomCode)
          if (set) {
            set.delete(restored)
          }
          if (restored.socketId) {
            this.bySocketId.delete(restored.socketId)
          }
          this.indexSession(rebound)
          return {
            session: rebound,
            reconnected: true,
          }
        }
      }
    }

    const playerId = this.idGenerator()
    const sessionToken = this.createToken(input.roomCode, playerId)
    const session: PlayerSession = {
      roomCode: input.roomCode,
      playerId,
      sessionToken,
      playerName: cleanName,
      socketId: input.socketId,
      connected: true,
      lastSeenAt: this.now(),
    }

    const previousOnSocket = this.bySocketId.get(input.socketId)
    if (previousOnSocket) {
      previousOnSocket.socketId = null
      previousOnSocket.connected = false
      previousOnSocket.lastSeenAt = this.now()
    }

    this.indexSession(session)
    return {
      session,
      reconnected: false,
    }
  }

  restoreSession(input: {
    readonly roomCode: string
    readonly playerId: string
    readonly playerName: string
    readonly sessionToken?: string
    readonly connected?: boolean
  }): PlayerSession {
    const existing = this.byRoomPlayer.get(roomPlayerKey(input.roomCode, input.playerId))
    if (existing) {
      return existing
    }
    const session: PlayerSession = {
      roomCode: input.roomCode,
      playerId: input.playerId,
      sessionToken: input.sessionToken ?? this.createToken(input.roomCode, input.playerId),
      playerName: input.playerName,
      socketId: null,
      connected: input.connected ?? false,
      lastSeenAt: this.now(),
    }
    this.indexSession(session)
    return session
  }

  removeSession(roomCode: string, playerId: string): void {
    const key = roomPlayerKey(roomCode, playerId)
    const session = this.byRoomPlayer.get(key)
    if (!session) return
    this.byRoomPlayer.delete(key)
    this.byRoomToken.delete(roomTokenKey(roomCode, session.sessionToken))
    if (session.socketId) {
      this.bySocketId.delete(session.socketId)
    }
    const set = this.roomSessions.get(roomCode)
    if (set) {
      set.delete(session)
      if (set.size === 0) {
        this.roomSessions.delete(roomCode)
      }
    }
  }

  disconnectSocket(socketId: string): PlayerSession | null {
    const session = this.bySocketId.get(socketId)
    if (!session) return null
    this.bySocketId.delete(socketId)
    session.socketId = null
    session.connected = false
    session.lastSeenAt = this.now()
    return session
  }

  touchSocket(socketId: string): PlayerSession | undefined {
    const session = this.bySocketId.get(socketId)
    if (session) {
      session.lastSeenAt = this.now()
    }
    return session
  }

  getBySocketId(socketId: string): PlayerSession | undefined {
    return this.bySocketId.get(socketId)
  }

  getByPlayerId(roomCode: string, playerId: string): PlayerSession | undefined {
    return this.byRoomPlayer.get(roomPlayerKey(roomCode, playerId))
  }

  getByToken(roomCode: string, sessionToken: string): PlayerSession | undefined {
    return this.byRoomToken.get(roomTokenKey(roomCode, sessionToken))
  }

  getRoomSessions(roomCode: string): readonly PlayerSession[] {
    const set = this.roomSessions.get(roomCode)
    return set ? [...set] : []
  }

  hasConnectedSessions(roomCode: string): boolean {
    const set = this.roomSessions.get(roomCode)
    if (!set) return false
    for (const session of set) {
      if (session.connected) return true
    }
    return false
  }

  isRoomExpired(roomCode: string, ttlMs?: number): boolean {
    const set = this.roomSessions.get(roomCode)
    if (!set || set.size === 0) return false
    let latestActivity = 0
    for (const session of set) {
      if (session.connected) return false
      if (session.lastSeenAt > latestActivity) {
        latestActivity = session.lastSeenAt
      }
    }
    const effectiveTtl = ttlMs ?? this.idleTtlMs
    return this.now() - latestActivity >= effectiveTtl
  }

  clearRoom(roomCode: string): void {
    const set = this.roomSessions.get(roomCode)
    if (!set) return
    for (const session of set) {
      this.byRoomPlayer.delete(roomPlayerKey(roomCode, session.playerId))
      this.byRoomToken.delete(roomTokenKey(roomCode, session.sessionToken))
      if (session.socketId) {
        this.bySocketId.delete(session.socketId)
      }
    }
    this.roomSessions.delete(roomCode)
  }

  pruneExpiredRooms(ttlMs?: number): readonly string[] {
    const expired: string[] = []
    for (const roomCode of this.roomSessions.keys()) {
      if (this.isRoomExpired(roomCode, ttlMs)) {
        expired.push(roomCode)
      }
    }
    for (const roomCode of expired) {
      this.clearRoom(roomCode)
    }
    return expired
  }
}
