import type { RoomManager } from './roomManager.ts'
import {
  isPlainObject,
  type RoomCommandRejectedMessage,
} from './types.ts'

export interface SocketIoEmitterLike {
  emit(event: string, ...args: unknown[]): unknown
}

export interface SocketIoSocketLike extends SocketIoEmitterLike {
  readonly id: string
  on(event: string, listener: (...args: unknown[]) => void): unknown
  join(room: string): void | Promise<void>
  leave(room: string): void | Promise<void>
}

export interface SocketIoServerLike {
  on(event: 'connection', listener: (socket: SocketIoSocketLike) => void): unknown
  off(event: 'connection', listener: (socket: SocketIoSocketLike) => void): unknown
  to(room: string): SocketIoEmitterLike
}

export function toSocketRoomKey(roomCode: string): string {
  return `mp:${roomCode}`
}

function emitRejected(socket: SocketIoSocketLike, error: RoomCommandRejectedMessage): void {
  socket.emit('room:command_rejected', error)
}

function emitInvalidPayload(
  socket: SocketIoSocketLike,
  message: string,
  commandId?: string,
): void {
  emitRejected(socket, {
    ...(commandId !== undefined ? { commandId } : {}),
    code: 'INVALID_PAYLOAD',
    message,
  })
}

function safeAsyncHandler(
  socket: SocketIoSocketLike,
  handler: (raw: unknown) => Promise<void>,
): (...args: unknown[]) => void {
  return (raw: unknown) => {
    void handler(raw).catch(() => {
      emitRejected(socket, {
        code: 'INTERNAL_ERROR',
        message: 'Erro interno ao processar a solicitação.',
      })
    })
  }
}

/**
 * Conecta os handlers do Contrato de Mensagens Multiplayer ao servidor Socket.IO.
 * Projetado para ser acoplado em `apps/server/server.ts` em uma única linha:
 * `attachMultiplayerHandlers(io, roomManager)`
 */
export function attachMultiplayerHandlers(
  io: SocketIoServerLike,
  roomManager: RoomManager,
): () => void {
  const onConnection = (socket: SocketIoSocketLike): void => {
    let joinedSocketRoom: string | null = null

    socket.on(
      'room:join',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:join inválido.')
        }
        const { roomCode, playerName, sessionToken } = raw
        if (typeof roomCode !== 'string' || typeof playerName !== 'string') {
          return emitInvalidPayload(
            socket,
            'room:join exige "roomCode" e "playerName" como strings.',
          )
        }
        if (sessionToken !== undefined && typeof sessionToken !== 'string') {
          return emitInvalidPayload(socket, '"sessionToken" deve ser uma string quando informado.')
        }

        const result = await roomManager.joinRoom({
          roomCode,
          playerName,
          socketId: socket.id,
          sessionToken,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        const targetRoomKey = toSocketRoomKey(result.value.session.roomCode)
        if (joinedSocketRoom && joinedSocketRoom !== targetRoomKey) {
          await socket.leave(joinedSocketRoom)
        }
        await socket.join(targetRoomKey)
        joinedSocketRoom = targetRoomKey

        // Token de sessão é estritamente privado ao socket que entrou
        socket.emit('room:session', result.value.session)
        io.to(targetRoomKey).emit('room:lobby_state', result.value.lobbyState)
        io.to(targetRoomKey).emit('room:match_state', result.value.matchState)
      }),
    )

    socket.on(
      'room:select_character',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:select_character inválido.')
        }
        const { roomCode, characterId } = raw
        if (typeof roomCode !== 'string' || typeof characterId !== 'string') {
          return emitInvalidPayload(
            socket,
            'room:select_character exige "roomCode" e "characterId" como strings.',
          )
        }

        const result = await roomManager.selectCharacter({
          roomCode,
          socketId: socket.id,
          characterId,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        const roomKey = toSocketRoomKey(result.value.roomCode)
        io.to(roomKey).emit('room:lobby_state', result.value.lobbyState)
        io.to(roomKey).emit('room:match_state', result.value.matchState)
      }),
    )

    socket.on(
      'room:select_scenario',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:select_scenario inválido.')
        }
        const { roomCode, scenarioId } = raw
        if (typeof roomCode !== 'string' || typeof scenarioId !== 'string') {
          return emitInvalidPayload(
            socket,
            'room:select_scenario exige "roomCode" e "scenarioId" como strings.',
          )
        }

        const result = await roomManager.selectScenario({
          roomCode,
          socketId: socket.id,
          scenarioId,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        const roomKey = toSocketRoomKey(result.value.roomCode)
        io.to(roomKey).emit('room:lobby_state', result.value.lobbyState)
        io.to(roomKey).emit('room:match_state', result.value.matchState)
      }),
    )

    socket.on(
      'room:set_ready',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:set_ready inválido.')
        }
        const { roomCode, ready } = raw
        if (typeof roomCode !== 'string' || typeof ready !== 'boolean') {
          return emitInvalidPayload(
            socket,
            'room:set_ready exige "roomCode" (string) e "ready" (boolean).',
          )
        }

        const result = await roomManager.setReady({
          roomCode,
          socketId: socket.id,
          ready,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        const roomKey = toSocketRoomKey(result.value.roomCode)
        io.to(roomKey).emit('room:lobby_state', result.value.lobbyState)
        io.to(roomKey).emit('room:match_state', result.value.matchState)
      }),
    )

    socket.on(
      'room:start_match',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:start_match inválido.')
        }
        const { roomCode } = raw
        if (typeof roomCode !== 'string') {
          return emitInvalidPayload(socket, 'room:start_match exige "roomCode" como string.')
        }

        const result = await roomManager.startMatch({
          roomCode,
          socketId: socket.id,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        const roomKey = toSocketRoomKey(result.value.roomCode)
        io.to(roomKey).emit('room:lobby_state', result.value.lobbyState)
        io.to(roomKey).emit('room:match_state', result.value.matchState)
      }),
    )

    socket.on(
      'room:command',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:command inválido.')
        }
        const { roomCode, commandId, expectedRevision, payload } = raw
        const safeCommandId = typeof commandId === 'string' ? commandId : undefined
        if (
          typeof roomCode !== 'string' ||
          typeof commandId !== 'string' ||
          typeof expectedRevision !== 'number' ||
          !isPlainObject(payload)
        ) {
          return emitInvalidPayload(
            socket,
            'room:command exige "roomCode", "commandId", "expectedRevision" (número) e "payload" (objeto).',
            safeCommandId,
          )
        }

        const result = await roomManager.executeCommand({
          roomCode,
          socketId: socket.id,
          commandId,
          expectedRevision,
          payload,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        if (result.value.idempotentReplay) {
          socket.emit('room:match_state', result.value.matchState)
        } else {
          const roomKey = toSocketRoomKey(result.value.roomCode)
          io.to(roomKey).emit('room:match_state', result.value.matchState)
        }
      }),
    )

    socket.on(
      'room:request_sync',
      safeAsyncHandler(socket, async (raw: unknown) => {
        if (!isPlainObject(raw)) {
          return emitInvalidPayload(socket, 'Payload de room:request_sync inválido.')
        }
        const { roomCode } = raw
        if (typeof roomCode !== 'string') {
          return emitInvalidPayload(socket, 'room:request_sync exige "roomCode" como string.')
        }

        const result = await roomManager.requestSync({
          roomCode,
          socketId: socket.id,
        })

        if (!result.ok) {
          return emitRejected(socket, result.error)
        }

        socket.emit('room:lobby_state', result.value.lobbyState)
        socket.emit('room:match_state', result.value.matchState)
      }),
    )

    socket.on('disconnect', () => {
      void roomManager
        .handleDisconnect(socket.id)
        .then(result => {
          if (!result) return
          const roomKey = toSocketRoomKey(result.roomCode)
          io.to(roomKey).emit('room:lobby_state', result.lobbyState)
          io.to(roomKey).emit('room:match_state', result.matchState)
        })
        .catch(() => {
          // Disconnect já concluído no transporte; silencia erros sem vazar stack trace.
        })
    })
  }

  io.on('connection', onConnection)

  return () => {
    io.off('connection', onConnection)
  }
}
