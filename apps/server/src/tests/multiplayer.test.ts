import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Server } from 'socket.io'
import { FileMatchStore, InMemoryMatchStore } from '../../persistence.ts'
import {
  RoomManager,
  attachMultiplayerHandlers,
  type RoomCommandRejectedMessage,
  type RoomLobbyStateMessage,
  type RoomMatchStateMessage,
  type RoomSessionMessage,
  type SocketIoEmitterLike,
  type SocketIoServerLike,
  type SocketIoSocketLike,
} from '../index.ts'

// Verificação estática de compatibilidade entre Socket.IO Server real e attachMultiplayerHandlers
type AssertAssignable<T, _U extends T> = true
type _CheckRealSocketIoServerCompat = AssertAssignable<SocketIoServerLike, Server>
const _socketIoCompat: _CheckRealSocketIoServerCompat = true
void _socketIoCompat

class InMemorySocket implements SocketIoSocketLike {
  readonly id: string
  readonly rooms = new Set<string>()
  readonly received: Array<{ readonly event: string; readonly payload: unknown }> = []

  private readonly serverHandlers = new EventEmitter()
  private readonly clientWaiters = new EventEmitter()
  private readonly server: InMemorySocketServer

  constructor(id: string, server: InMemorySocketServer) {
    this.id = id
    this.server = server
  }

  on(event: string, listener: (...args: unknown[]) => void): void {
    this.serverHandlers.on(event, listener)
  }

  emit(event: string, ...args: unknown[]): void {
    const payload = args[0]
    this.received.push({ event, payload })
    this.clientWaiters.emit(event, payload)
  }

  join(room: string): void {
    this.rooms.add(room)
    this.server.addToRoom(room, this)
  }

  leave(room: string): void {
    this.rooms.delete(room)
    this.server.removeFromRoom(room, this)
  }

  sendFromClient(event: string, payload: unknown): void {
    this.serverHandlers.emit(event, payload)
  }

  disconnectClient(): void {
    for (const room of [...this.rooms]) {
      this.leave(room)
    }
    this.serverHandlers.emit('disconnect')
  }

  nextEvent<T>(event: string, timeoutMs = 2000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.clientWaiters.off(event, onData)
        reject(new Error(`Timeout aguardando evento "${event}" no socket "${this.id}"`))
      }, timeoutMs)

      const onData = (payload: T) => {
        clearTimeout(timer)
        resolve(payload)
      }

      this.clientWaiters.once(event, onData)
    })
  }
}

class InMemorySocketServer implements SocketIoServerLike {
  private readonly listeners = new Set<(socket: SocketIoSocketLike) => void>()
  private readonly rooms = new Map<string, Set<InMemorySocket>>()

  on(event: 'connection', listener: (socket: SocketIoSocketLike) => void): void {
    if (event === 'connection') {
      this.listeners.add(listener)
    }
  }

  off(event: 'connection', listener: (socket: SocketIoSocketLike) => void): void {
    if (event === 'connection') {
      this.listeners.delete(listener)
    }
  }

  addToRoom(room: string, socket: InMemorySocket): void {
    let set = this.rooms.get(room)
    if (!set) {
      set = new Set<InMemorySocket>()
      this.rooms.set(room, set)
    }
    set.add(socket)
  }

  removeFromRoom(room: string, socket: InMemorySocket): void {
    const set = this.rooms.get(room)
    if (!set) return
    set.delete(socket)
    if (set.size === 0) {
      this.rooms.delete(room)
    }
  }

  to(room: string): SocketIoEmitterLike {
    const targets = [...(this.rooms.get(room) ?? [])]
    return {
      emit: (event: string, ...args: unknown[]) => {
        for (const target of targets) {
          target.emit(event, ...args)
        }
      },
    }
  }

  connect(socketId: string): InMemorySocket {
    const socket = new InMemorySocket(socketId, this)
    for (const listener of this.listeners) {
      listener(socket)
    }
    return socket
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

test('lobby completo, seleção exclusiva de personagem/cenário, prontidão e início único (C05)', async () => {
  const manager = new RoomManager({ store: new InMemoryMatchStore() })

  const joinA = await manager.joinRoom({
    roomCode: 'Ponte-Norte',
    playerName: 'Ana',
    socketId: 'sock-a',
  })
  assert.equal(joinA.ok, true)
  if (!joinA.ok) return

  const joinB = await manager.joinRoom({
    roomCode: 'ponte-norte',
    playerName: 'Bruno',
    socketId: 'sock-b',
  })
  assert.equal(joinB.ok, true)
  if (!joinB.ok) return

  assert.equal(joinB.value.lobbyState.hostPlayerId, joinA.value.session.playerId)
  assert.equal(joinB.value.lobbyState.seats.length, 2)

  // Escolha exclusiva de personagens
  const pickA = await manager.selectCharacter({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
    characterId: 'clovis',
  })
  assert.equal(pickA.ok, true)

  const duplicatePickB = await manager.selectCharacter({
    roomCode: 'ponte-norte',
    socketId: 'sock-b',
    characterId: 'clovis',
  })
  assert.equal(duplicatePickB.ok, false)
  if (!duplicatePickB.ok) {
    assert.equal(duplicatePickB.error.code, 'CHARACTER_UNAVAILABLE')
  }

  const pickB = await manager.selectCharacter({
    roomCode: 'ponte-norte',
    socketId: 'sock-b',
    characterId: 'nelly',
  })
  assert.equal(pickB.ok, true)
  if (!pickB.ok) return
  assert.equal(pickB.value.lobbyState.availableCharacters.includes('clovis'), false)
  assert.equal(pickB.value.lobbyState.availableCharacters.includes('nelly'), false)

  // Seleção de cenário apenas pelo anfitrião e faixa 0–4
  const scenarioByGuest = await manager.selectScenario({
    roomCode: 'ponte-norte',
    socketId: 'sock-b',
    scenarioId: '2',
  })
  assert.equal(scenarioByGuest.ok, false)
  if (!scenarioByGuest.ok) assert.equal(scenarioByGuest.error.code, 'NOT_HOST')

  const invalidScenario = await manager.selectScenario({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
    scenarioId: '99',
  })
  assert.equal(invalidScenario.ok, false)
  if (!invalidScenario.ok) assert.equal(invalidScenario.error.code, 'INVALID_SCENARIO')

  const quest10Ok = await manager.selectScenario({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
    scenarioId: '10',
  })
  assert.equal(quest10Ok.ok, true)
  if (!quest10Ok.ok) return
  assert.equal(quest10Ok.value.lobbyState.scenarioId, '10')

  const scenarioOk = await manager.selectScenario({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
    scenarioId: '2',
  })
  assert.equal(scenarioOk.ok, true)
  if (!scenarioOk.ok) return
  assert.equal(scenarioOk.value.lobbyState.scenarioId, '2')

  // Não inicia antes de todos marcarem pronto
  const earlyStart = await manager.startMatch({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
  })
  assert.equal(earlyStart.ok, false)
  if (!earlyStart.ok) assert.equal(earlyStart.error.code, 'NOT_ALL_READY')

  assert.equal(
    (await manager.setReady({ roomCode: 'ponte-norte', socketId: 'sock-a', ready: true })).ok,
    true,
  )
  assert.equal(
    (await manager.setReady({ roomCode: 'ponte-norte', socketId: 'sock-b', ready: true })).ok,
    true,
  )

  // Início único
  const started = await manager.startMatch({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
  })
  assert.equal(started.ok, true)
  if (!started.ok) return

  const { matchState } = started.value
  assert.equal(matchState.state.started, true)
  assert.equal(matchState.state.round, 1)
  assert.equal(matchState.state.activePlayerId, joinA.value.session.playerId)

  const handA = matchState.state.inventories[joinA.value.session.playerId].hands
  const handB = matchState.state.inventories[joinB.value.session.playerId].hands
  assert.equal(handA.length, 2)
  assert.equal(handB.length, 2)
  const allIds = new Set([...handA, ...handB].map(item => item.instanceId))
  assert.equal(allIds.size, 4)

  // Repetir início é rejeitado sem reembaralhar nem alterar revisão
  const revBefore = matchState.revision
  const secondStart = await manager.startMatch({
    roomCode: 'ponte-norte',
    socketId: 'sock-a',
  })
  assert.equal(secondStart.ok, false)
  if (!secondStart.ok) {
    assert.equal(secondStart.error.code, 'MATCH_ALREADY_STARTED')
    assert.equal(secondStart.error.currentRevision, revBefore)
  }

  const syncAfter = await manager.requestSync({
    roomCode: 'ponte-norte',
    socketId: 'sock-b',
  })
  assert.equal(syncAfter.ok, true)
  if (!syncAfter.ok) return
  assert.equal(syncAfter.value.matchState.revision, revBefore)
  assert.deepEqual(
    syncAfter.value.matchState.state.inventories[joinA.value.session.playerId].hands,
    handA,
  )
})

test('fora de turno, revisão obsoleta, idempotência por commandId e conflito de payload', async () => {
  const manager = new RoomManager({ store: new InMemoryMatchStore() })

  const joinA = await manager.joinRoom({ roomCode: 'sala-cmd', playerName: 'Ana', socketId: 's-a' })
  const joinB = await manager.joinRoom({ roomCode: 'sala-cmd', playerName: 'Bruno', socketId: 's-b' })
  assert.equal(joinA.ok && joinB.ok, true)
  if (!joinA.ok || !joinB.ok) return

  await manager.setReady({ roomCode: 'sala-cmd', socketId: 's-a', ready: true })
  await manager.setReady({ roomCode: 'sala-cmd', socketId: 's-b', ready: true })
  const startRes = await manager.startMatch({ roomCode: 'sala-cmd', socketId: 's-a' })
  assert.equal(startRes.ok, true)
  if (!startRes.ok) return

  const startRev = startRes.value.matchState.revision

  // 1. Comando fora de turno (Bruno tenta agir no turno de Ana) não altera revisão
  const outOfTurn = await manager.executeCommand({
    roomCode: 'sala-cmd',
    socketId: 's-b',
    commandId: 'cmd-b-early',
    expectedRevision: startRev,
    payload: { type: 'end_turn' },
  })
  assert.equal(outOfTurn.ok, false)
  if (!outOfTurn.ok) {
    assert.equal(outOfTurn.error.code, 'OUT_OF_TURN')
    assert.equal(outOfTurn.error.currentRevision, startRev)
  }

  // 2. Revisão obsoleta é rejeitada com STALE_REVISION
  const stale = await manager.executeCommand({
    roomCode: 'sala-cmd',
    socketId: 's-a',
    commandId: 'cmd-stale',
    expectedRevision: startRev - 1,
    payload: { type: 'search' },
  })
  assert.equal(stale.ok, false)
  if (!stale.ok) {
    assert.equal(stale.error.code, 'STALE_REVISION')
    assert.equal(stale.error.currentRevision, startRev)
  }

  // 3. Comando válido (search) avança revisão e compra 1 carta
  const deckBefore = startRes.value.matchState.state.deckRemainingCount
  const search1 = await manager.executeCommand({
    roomCode: 'sala-cmd',
    socketId: 's-a',
    commandId: 'cmd-search-1',
    expectedRevision: startRev,
    payload: { type: 'search', preferSlot: 'backpack' },
  })
  assert.equal(search1.ok, true)
  if (!search1.ok) return
  assert.equal(search1.value.idempotentReplay, false)
  assert.equal(search1.value.matchState.revision, startRev + 1)
  assert.equal(search1.value.matchState.state.deckRemainingCount, deckBefore - 1)

  // 4. Reenvio do mesmo commandId com o mesmo payload (mesmo usando expectedRevision antigo) é idempotente
  const searchReplay = await manager.executeCommand({
    roomCode: 'sala-cmd',
    socketId: 's-a',
    commandId: 'cmd-search-1',
    expectedRevision: startRev,
    payload: { preferSlot: 'backpack', type: 'search' },
  })
  assert.equal(searchReplay.ok, true)
  if (!searchReplay.ok) return
  assert.equal(searchReplay.value.idempotentReplay, true)
  assert.equal(searchReplay.value.matchState.revision, startRev + 1)
  assert.equal(searchReplay.value.matchState.state.deckRemainingCount, deckBefore - 1)

  // 5. Mesmo commandId com payload diferente é rejeitado com COMMAND_ID_CONFLICT
  const conflict = await manager.executeCommand({
    roomCode: 'sala-cmd',
    socketId: 's-a',
    commandId: 'cmd-search-1',
    expectedRevision: startRev + 1,
    payload: { type: 'end_turn' },
  })
  assert.equal(conflict.ok, false)
  if (!conflict.ok) {
    assert.equal(conflict.error.code, 'COMMAND_ID_CONFLICT')
    assert.equal(conflict.error.currentRevision, startRev + 1)
  }
})

test('desconexão + reconexão com sessionToken preserva assento, personagem e mão sem redistribuir cartas', async () => {
  let fakeNow = 1_700_000_000_000
  const manager = new RoomManager({
    store: new InMemoryMatchStore(),
    now: () => fakeNow,
    idleTtlMs: 60_000,
  })

  const joinA = await manager.joinRoom({ roomCode: 'torre-oeste', playerName: 'Ana', socketId: 'sock-1' })
  const joinB = await manager.joinRoom({ roomCode: 'torre-oeste', playerName: 'Bruno', socketId: 'sock-2' })
  assert.equal(joinA.ok && joinB.ok, true)
  if (!joinA.ok || !joinB.ok) return

  await manager.selectCharacter({ roomCode: 'torre-oeste', socketId: 'sock-1', characterId: 'ann' })
  await manager.selectCharacter({ roomCode: 'torre-oeste', socketId: 'sock-2', characterId: 'samson' })
  await manager.setReady({ roomCode: 'torre-oeste', socketId: 'sock-1', ready: true })
  await manager.setReady({ roomCode: 'torre-oeste', socketId: 'sock-2', ready: true })

  const started = await manager.startMatch({ roomCode: 'torre-oeste', socketId: 'sock-1' })
  assert.equal(started.ok, true)
  if (!started.ok) return

  const initialHandA = started.value.matchState.state.inventories[joinA.value.session.playerId].hands
  const initialDeckCount = started.value.matchState.state.deckRemainingCount

  // Ambos desconectam — sala não é destruída imediatamente
  const discA = await manager.handleDisconnect('sock-1')
  const discB = await manager.handleDisconnect('sock-2')
  assert.ok(discA)
  assert.ok(discB)
  assert.equal(manager.hasRoomInMemory('torre-oeste'), true)
  assert.equal(manager.pruneIdleRooms().length, 0)

  // Ana reconecta com novo socket.id e mesmo sessionToken
  const reconnectA = await manager.joinRoom({
    roomCode: 'torre-oeste',
    playerName: 'Ana',
    socketId: 'sock-1-new',
    sessionToken: joinA.value.session.sessionToken,
  })
  assert.equal(reconnectA.ok, true)
  if (!reconnectA.ok) return

  assert.equal(reconnectA.value.reconnected, true)
  assert.equal(reconnectA.value.session.playerId, joinA.value.session.playerId)
  assert.equal(
    reconnectA.value.matchState.state.seats[joinA.value.session.playerId].characterId,
    'ann',
  )
  assert.equal(
    reconnectA.value.matchState.state.seats[joinA.value.session.playerId].connected,
    true,
  )
  assert.deepEqual(
    reconnectA.value.matchState.state.inventories[joinA.value.session.playerId].hands,
    initialHandA,
  )
  assert.equal(reconnectA.value.matchState.state.deckRemainingCount, initialDeckCount)

  // Novo jogador desconhecido não consegue entrar após início
  const intruder = await manager.joinRoom({
    roomCode: 'torre-oeste',
    playerName: 'Carlos',
    socketId: 'sock-intruder',
  })
  assert.equal(intruder.ok, false)
  if (!intruder.ok) {
    assert.equal(intruder.error.code, 'MATCH_ALREADY_STARTED')
  }

  // Após desconectar novamente e expirar TTL, despeja da memória mas recupera do store
  await manager.handleDisconnect('sock-1-new')
  fakeNow += 120_000
  const pruned = manager.pruneIdleRooms()
  assert.deepEqual(pruned, ['torre-oeste'])
  assert.equal(manager.hasRoomInMemory('torre-oeste'), false)

  const recovered = await manager.joinRoom({
    roomCode: 'torre-oeste',
    playerName: 'Ana',
    socketId: 'sock-1-after-ttl',
    sessionToken: joinA.value.session.sessionToken,
  })
  assert.equal(recovered.ok, true)
  if (!recovered.ok) return
  assert.equal(recovered.value.session.playerId, joinA.value.session.playerId)
  assert.deepEqual(
    recovered.value.matchState.state.inventories[joinA.value.session.playerId].hands,
    initialHandA,
  )
})

test('C12: reinício de instância do RoomManager sobre FileMatchStore restaura revisão, rodada, inventários e RNG', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vigilia-mp-c12-'))
  try {
    const store1 = new FileMatchStore(dir)
    const manager1 = new RoomManager({ store: store1 })

    const joinA = await manager1.joinRoom({ roomCode: 'cripta-01', playerName: 'Ana', socketId: 'a1' })
    const joinB = await manager1.joinRoom({ roomCode: 'cripta-01', playerName: 'Bruno', socketId: 'b1' })
    assert.equal(joinA.ok && joinB.ok, true)
    if (!joinA.ok || !joinB.ok) return

    await manager1.selectScenario({ roomCode: 'cripta-01', socketId: 'a1', scenarioId: '3' })
    await manager1.selectCharacter({ roomCode: 'cripta-01', socketId: 'a1', characterId: 'clovis' })
    await manager1.selectCharacter({ roomCode: 'cripta-01', socketId: 'b1', characterId: 'silas' })
    await manager1.setReady({ roomCode: 'cripta-01', socketId: 'a1', ready: true })
    await manager1.setReady({ roomCode: 'cripta-01', socketId: 'b1', ready: true })

    const startRes = await manager1.startMatch({ roomCode: 'cripta-01', socketId: 'a1' })
    assert.equal(startRes.ok, true)
    if (!startRes.ok) return

    // Ana busca uma carta e encerra o turno (passa para Bruno)
    const searchRes = await manager1.executeCommand({
      roomCode: 'cripta-01',
      socketId: 'a1',
      commandId: 'cmd-1',
      expectedRevision: startRes.value.matchState.revision,
      payload: { type: 'search' },
    })
    assert.equal(searchRes.ok, true)
    if (!searchRes.ok) return

    const endTurnRes = await manager1.executeCommand({
      roomCode: 'cripta-01',
      socketId: 'a1',
      commandId: 'cmd-2',
      expectedRevision: searchRes.value.matchState.revision,
      payload: { type: 'end_turn' },
    })
    assert.equal(endTurnRes.ok, true)
    if (!endTurnRes.ok) return

    const stateBeforeRestart = endTurnRes.value.matchState

    // Reinício completo: nova instância de FileMatchStore e RoomManager
    const store2 = new FileMatchStore(dir)
    const manager2 = new RoomManager({ store: store2 })

    const restoredState = await manager2.getPersistedMatchState('cripta-01')
    assert.ok(restoredState)
    assert.equal(restoredState.revision, stateBeforeRestart.revision)
    assert.equal(restoredState.state.round, stateBeforeRestart.state.round)
    assert.equal(restoredState.state.scenarioId, '3')
    assert.equal(restoredState.state.activePlayerId, joinB.value.session.playerId)
    assert.equal(
      restoredState.state.deckRemainingCount,
      stateBeforeRestart.state.deckRemainingCount,
    )
    assert.deepEqual(restoredState.state.inventories, stateBeforeRestart.state.inventories)
    assert.deepEqual(restoredState.state.reservesByType, stateBeforeRestart.state.reservesByType)

    // Bruno reconecta com seu sessionToken original na nova instância e continua o turno
    const rejoinB = await manager2.joinRoom({
      roomCode: 'cripta-01',
      playerName: 'Bruno',
      socketId: 'b2-reconnected',
      sessionToken: joinB.value.session.sessionToken,
    })
    assert.equal(rejoinB.ok, true)
    if (!rejoinB.ok) return
    assert.equal(rejoinB.value.reconnected, true)
    assert.equal(rejoinB.value.session.playerId, joinB.value.session.playerId)

    // Bruno encerra seu turno -> fase enemy_turn
    const brunoEnd = await manager2.executeCommand({
      roomCode: 'cripta-01',
      socketId: 'b2-reconnected',
      commandId: 'cmd-3',
      expectedRevision: rejoinB.value.matchState.revision,
      payload: { type: 'end_turn' },
    })
    assert.equal(brunoEnd.ok, true)
    if (!brunoEnd.ok) return
    assert.equal(brunoEnd.value.matchState.state.phase, 'enemy_turn')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('socketBridge: contrato de eventos, isolamento de terceira sala, segurança de payload e reconexão', async () => {
  const io = new InMemorySocketServer()
  const roomManager = new RoomManager({ store: new InMemoryMatchStore() })
  const detach = attachMultiplayerHandlers(io, roomManager)

  try {
    const clientA = io.connect('ws-a')
    const clientB = io.connect('ws-b')
    const clientOtherRoom = io.connect('ws-c')

    // Terceiro cliente entra em sala isolada
    const otherSessionP = clientOtherRoom.nextEvent<RoomSessionMessage>('room:session')
    const otherMatchP = clientOtherRoom.nextEvent<RoomMatchStateMessage>('room:match_state')
    clientOtherRoom.sendFromClient('room:join', {
      roomCode: 'sala-isolada',
      playerName: 'Clara',
    })
    await Promise.all([otherSessionP, otherMatchP])
    const otherEventsBefore = clientOtherRoom.received.length

    // A entra na sala principal
    const sessionAP = clientA.nextEvent<RoomSessionMessage>('room:session')
    const lobbyAP = clientA.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    const matchAP = clientA.nextEvent<RoomMatchStateMessage>('room:match_state')
    clientA.sendFromClient('room:join', { roomCode: 'sala-principal', playerName: 'Ana' })
    const [sessionA, , matchA] = await Promise.all([sessionAP, lobbyAP, matchAP])

    // Nunca vazar sessionToken ou drawPile no payload público
    const serializedMatch = JSON.stringify(matchA)
    assert.equal(serializedMatch.includes(sessionA.sessionToken), false)
    assert.equal(serializedMatch.includes('drawPile'), false)

    // B entra na sala principal
    const sessionBP = clientB.nextEvent<RoomSessionMessage>('room:session')
    const lobbyBForAP = clientA.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    const lobbyBForBP = clientB.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    clientB.sendFromClient('room:join', { roomCode: 'sala-principal', playerName: 'Bruno' })
    const [sessionB, lobbyOnA, lobbyOnB] = await Promise.all([
      sessionBP,
      lobbyBForAP,
      lobbyBForBP,
    ])
    assert.deepEqual(lobbyOnA, lobbyOnB)
    assert.equal(lobbyOnA.seats.length, 2)

    // Garante que clientA nunca recebeu o sessionToken de clientB
    assert.equal(JSON.stringify(clientA.received).includes(sessionB.sessionToken), false)

    // Seleção de personagens, prontidão e início
    const p1 = clientA.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    clientA.sendFromClient('room:select_character', {
      roomCode: 'sala-principal',
      characterId: 'clovis',
    })
    await p1

    const p2 = clientB.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    clientB.sendFromClient('room:select_character', {
      roomCode: 'sala-principal',
      characterId: 'baldric',
    })
    await p2

    const r1 = clientA.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    clientA.sendFromClient('room:set_ready', { roomCode: 'sala-principal', ready: true })
    await r1

    const r2 = clientB.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    clientB.sendFromClient('room:set_ready', { roomCode: 'sala-principal', ready: true })
    await r2

    const startMatchAP = clientA.nextEvent<RoomMatchStateMessage>('room:match_state')
    const startMatchBP = clientB.nextEvent<RoomMatchStateMessage>('room:match_state')
    clientA.sendFromClient('room:start_match', { roomCode: 'sala-principal' })
    const [startedA, startedB] = await Promise.all([startMatchAP, startMatchBP])
    assert.deepEqual(startedA, startedB)
    assert.equal(startedA.state.round, 1)
    assert.equal(startedA.state.activePlayerId, sessionA.playerId)

    // B envia comando fora do turno -> rejeitado sem alterar revisão nem vazar stack trace
    const rejectedP = clientB.nextEvent<RoomCommandRejectedMessage>('room:command_rejected')
    clientB.sendFromClient('room:command', {
      roomCode: 'sala-principal',
      commandId: 'sock-cmd-wrong-turn',
      expectedRevision: startedA.revision,
      payload: { type: 'end_turn' },
    })
    const rejected = await rejectedP
    assert.equal(rejected.code, 'OUT_OF_TURN')
    assert.equal(rejected.commandId, 'sock-cmd-wrong-turn')
    assert.equal(rejected.currentRevision, startedA.revision)
    assert.equal('stack' in rejected, false)

    // Payload malformado -> rejeitado com INVALID_PAYLOAD
    const malformedP = clientB.nextEvent<RoomCommandRejectedMessage>('room:command_rejected')
    clientB.sendFromClient('room:command', { roomCode: 'sala-principal', payload: 'not-an-object' })
    const malformed = await malformedP
    assert.equal(malformed.code, 'INVALID_PAYLOAD')

    // A encerra o turno -> ambos recebem mesma revisão e Bruno vira ativo
    const nextAP = clientA.nextEvent<RoomMatchStateMessage>('room:match_state')
    const nextBP = clientB.nextEvent<RoomMatchStateMessage>('room:match_state')
    clientA.sendFromClient('room:command', {
      roomCode: 'sala-principal',
      commandId: 'sock-cmd-end-a',
      expectedRevision: startedA.revision,
      payload: { type: 'end_turn' },
    })
    const [nextA, nextB] = await Promise.all([nextAP, nextBP])
    assert.deepEqual(nextA, nextB)
    assert.equal(nextA.state.activePlayerId, sessionB.playerId)

    // room:request_sync devolve estado atualizado apenas ao solicitante
    const syncLobbyP = clientB.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    const syncMatchP = clientB.nextEvent<RoomMatchStateMessage>('room:match_state')
    clientB.sendFromClient('room:request_sync', { roomCode: 'sala-principal' })
    const [syncLobby, syncMatch] = await Promise.all([syncLobbyP, syncMatchP])
    assert.equal(syncLobby.started, true)
    assert.equal(syncMatch.revision, nextA.revision)

    // A desconecta e reconecta com novo socket.id + mesmo sessionToken preservando mão
    const handABeforeDisconnect = nextA.state.inventories[sessionA.playerId].hands
    const discNoticeP = clientB.nextEvent<RoomLobbyStateMessage>('room:lobby_state')
    clientA.disconnectClient()
    const lobbyAfterDisc = await discNoticeP
    assert.equal(
      lobbyAfterDisc.seats.find(s => s.playerId === sessionA.playerId)?.connected,
      false,
    )

    const clientAReconnected = io.connect('ws-a-reconnected')
    const recSessionP = clientAReconnected.nextEvent<RoomSessionMessage>('room:session')
    const recMatchP = clientAReconnected.nextEvent<RoomMatchStateMessage>('room:match_state')
    clientAReconnected.sendFromClient('room:join', {
      roomCode: 'sala-principal',
      playerName: 'Ana',
      sessionToken: sessionA.sessionToken,
    })
    const [recSession, recMatch] = await Promise.all([recSessionP, recMatchP])
    assert.equal(recSession.playerId, sessionA.playerId)
    assert.deepEqual(recMatch.state.inventories[sessionA.playerId].hands, handABeforeDisconnect)

    // Garante isolamento total da terceira sala: nenhum evento recebido desde o join inicial
    await delay(25)
    assert.equal(clientOtherRoom.received.length, otherEventsBefore)
  } finally {
    detach()
  }
})
