import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
// @ts-expect-error TS5097: Node 26 native TypeScript test runner requires explicit .ts extension
import { createFakeSocket, createFixtureLobbyState } from '../fixtures.ts'
import {
  DEFAULT_SCENARIOS,
  evaluateStartMatchEligibility,
  getCharacterOwnerSeat,
  isCharacterTakenByOther,
// @ts-expect-error TS5097: Node 26 native TypeScript test runner requires explicit .ts extension
} from '../lobbyRules.ts'
import {
  buildShareableRoomUrl,
  generateRoomCode,
  normalizeRoomCode,
  parseRoomCodeFromSearch,
  validateRoomCode,
// @ts-expect-error TS5097: Node 26 native TypeScript test runner requires explicit .ts extension
} from '../roomCode.ts'
// @ts-expect-error TS5097: Node 26 native TypeScript test runner requires explicit .ts extension
import { createRoomClientAdapter } from '../roomClientAdapter.ts'
import {
  createMemorySessionStorage,
  readStoredSessionToken,
// @ts-expect-error TS5097: Node 26 native TypeScript test runner requires explicit .ts extension
} from '../sessionStorage.ts'
import type { LobbySeat } from '../types'

describe('roomCode — validação, normalização e URL compartilhável', () => {
  it('normaliza e valida códigos alfanuméricos entre 3 e 16 caracteres', () => {
    assert.equal(normalizeRoomCode('  cinzas01  '), 'CINZAS01')

    const validShort = validateRoomCode('abc')
    assert.equal(validShort.valid, true)
    assert.equal(validShort.normalized, 'ABC')
    assert.equal(validShort.error, undefined)

    const validMax = validateRoomCode('a1b2c3d4e5f6g7h8')
    assert.equal(validMax.valid, true)
    assert.equal(validMax.normalized, 'A1B2C3D4E5F6G7H8')
  })

  it('rejeita códigos vazios, curtos, longos demais ou com símbolos', () => {
    assert.equal(validateRoomCode('').valid, false)
    assert.equal(validateRoomCode('  ').valid, false)
    assert.equal(validateRoomCode('AB').valid, false)
    assert.equal(validateRoomCode('ABCDEFGHIJKLMNOPQ').valid, false)
    assert.equal(validateRoomCode('AB-12').valid, false)
    assert.equal(validateRoomCode('SALA 1').valid, false)
    assert.equal(validateRoomCode('vigília').valid, false)
  })

  it('gera códigos amigáveis válidos de 3 a 16 caracteres', () => {
    const deterministic = generateRoomCode(6, () => 0)
    assert.equal(deterministic.length, 6)
    assert.equal(validateRoomCode(deterministic).valid, true)

    const clampedShort = generateRoomCode(1, () => 0.5)
    assert.equal(clampedShort.length, 3)

    const clampedLong = generateRoomCode(30, () => 0.99)
    assert.equal(clampedLong.length, 16)
  })

  it('extrai e normaliza ?sala=... de querystrings e URLs completas', () => {
    assert.equal(parseRoomCodeFromSearch('?sala=cinzas'), 'CINZAS')
    assert.equal(parseRoomCodeFromSearch('sala=torre9&debug=1'), 'TORRE9')
    assert.equal(
      parseRoomCodeFromSearch('http://localhost:5173/mesa?modo=coop&sala=fortaleza04#topo'),
      'FORTALEZA04',
    )
    assert.equal(parseRoomCodeFromSearch('?outro=valor'), null)
    assert.equal(parseRoomCodeFromSearch('?sala=a!'), null)
    assert.equal(parseRoomCodeFromSearch(''), null)
  })

  it('monta URL compartilhável preservando outros parâmetros e rejeitando código inválido', () => {
    const built = buildShareableRoomUrl(
      'http://localhost:5173/mesa?tema=escuro#lobby',
      '  cinzas42 ',
    )
    assert.equal(built, 'http://localhost:5173/mesa?tema=escuro&sala=CINZAS42#lobby')

    assert.throws(() => buildShareableRoomUrl('http://localhost:5173/', 'ab'))
  })
})

describe('RoomClientAdapter — contrato Socket.IO, sessão e reconexão', () => {
  it('emite room:join, persiste sessionToken e reutiliza token em reconexões/novas instâncias', () => {
    const storage = createMemorySessionStorage()
    const socket1 = createFakeSocket(true)
    const adapter1 = createRoomClientAdapter({
      socket: socket1,
      storage,
    })

    const sentPayload = adapter1.join({
      roomCode: '  cinzas ',
      playerName: 'Kaique',
    })

    assert.deepEqual(sentPayload, {
      roomCode: 'CINZAS',
      playerName: 'Kaique',
    })
    assert.deepEqual(socket1.emitted[0], {
      event: 'room:join',
      payload: { roomCode: 'CINZAS', playerName: 'Kaique' },
    })

    socket1.triggerServerEvent('room:session', {
      roomCode: 'CINZAS',
      playerId: 'player-1',
      sessionToken: 'tok-abc-123',
    })

    assert.equal(readStoredSessionToken(storage, 'CINZAS'), 'tok-abc-123')
    assert.equal(adapter1.getSnapshot().playerId, 'player-1')
    assert.equal(adapter1.getSnapshot().sessionToken, 'tok-abc-123')
    adapter1.dispose()

    const socket2 = createFakeSocket(true)
    const adapter2 = createRoomClientAdapter({
      socket: socket2,
      storage,
    })

    const rejoinPayload = adapter2.join({
      roomCode: 'cinzas',
      playerName: 'Kaique',
    })

    assert.deepEqual(rejoinPayload, {
      roomCode: 'CINZAS',
      playerName: 'Kaique',
      sessionToken: 'tok-abc-123',
    })
    assert.deepEqual(socket2.emitted[0], {
      event: 'room:join',
      payload: {
        roomCode: 'CINZAS',
        playerName: 'Kaique',
        sessionToken: 'tok-abc-123',
      },
    })
    adapter2.dispose()
  })

  it('emite eventos de lobby e impede duplo clique em room:start_match', () => {
    const socket = createFakeSocket(true)
    const adapter = createRoomClientAdapter({
      socket,
      storage: createMemorySessionStorage(),
    })

    adapter.join({ roomCode: 'TORRE1', playerName: 'Kaique' })
    adapter.selectCharacter('aldren')
    adapter.selectScenario('3')
    adapter.setReady(true)

    const firstStart = adapter.startMatch()
    const secondStart = adapter.startMatch()

    assert.equal(firstStart, true)
    assert.equal(secondStart, false)

    assert.deepEqual(socket.emitted.slice(1), [
      {
        event: 'room:select_character',
        payload: { roomCode: 'TORRE1', characterId: 'aldren' },
      },
      {
        event: 'room:select_scenario',
        payload: { roomCode: 'TORRE1', scenarioId: '3' },
      },
      {
        event: 'room:set_ready',
        payload: { roomCode: 'TORRE1', ready: true },
      },
      {
        event: 'room:start_match',
        payload: { roomCode: 'TORRE1' },
      },
    ])

    adapter.dispose()
  })

  it('envia room:command com commandId único/determinístico e expectedRevision sincronizado', () => {
    const socket = createFakeSocket(true)
    const adapter = createRoomClientAdapter({
      socket,
      storage: createMemorySessionStorage(),
      commandIdPrefix: 'cmd',
      now: () => 1700000000000,
    })

    adapter.join({ roomCode: 'CINZAS', playerName: 'Kaique' })
    socket.triggerServerEvent('room:match_state', {
      roomCode: 'CINZAS',
      revision: 7,
      state: { round: 2 },
      lastEvent: { type: 'turn_started' },
    })

    assert.equal(adapter.getSnapshot().revision, 7)

    const firstCmd = adapter.sendCommand({ type: 'move', targetZoneId: 'z2' })
    const secondCmd = adapter.sendCommand({ type: 'open_door', doorId: 'd1' })

    assert.deepEqual(firstCmd, {
      roomCode: 'CINZAS',
      commandId: 'cmd-CINZAS-1700000000000-1',
      expectedRevision: 7,
      payload: { type: 'move', targetZoneId: 'z2' },
    })
    assert.equal(secondCmd.commandId, 'cmd-CINZAS-1700000000000-2')
    assert.notEqual(firstCmd.commandId, secondCmd.commandId)

    const emittedCommands = socket.emitted.filter(item => item.event === 'room:command')
    assert.equal(emittedCommands.length, 2)
    assert.deepEqual(emittedCommands[0]?.payload, firstCmd)

    adapter.dispose()
  })

  it('trata room:command_rejected e solicita room:request_sync quando currentRevision está à frente', () => {
    const socket = createFakeSocket(true)
    const adapter = createRoomClientAdapter({
      socket,
      storage: createMemorySessionStorage(),
    })

    adapter.join({ roomCode: 'CINZAS', playerName: 'Kaique' })
    socket.triggerServerEvent('room:match_state', {
      roomCode: 'CINZAS',
      revision: 4,
      state: { round: 1 },
    })

    socket.clearEmitted()

    socket.triggerServerEvent('room:command_rejected', {
      commandId: 'cmd-1',
      code: 'REVISION_MISMATCH',
      message: 'Estado desatualizado.',
      currentRevision: 6,
    })

    const snap = adapter.getSnapshot()
    assert.equal(snap.lastRejected?.code, 'REVISION_MISMATCH')
    assert.equal(snap.lastRejected?.currentRevision, 6)
    assert.equal(snap.isSyncing, true)
    assert.deepEqual(socket.emitted, [
      {
        event: 'room:request_sync',
        payload: { roomCode: 'CINZAS' },
      },
    ])

    adapter.clearRejection()
    assert.equal(adapter.getSnapshot().lastRejected, null)
    adapter.dispose()
  })

  it('preserva estado local ao cair e envia room:join + room:request_sync ao reconectar', () => {
    const storage = createMemorySessionStorage()
    const socket = createFakeSocket(true)
    const adapter = createRoomClientAdapter({
      socket,
      storage,
    })

    adapter.join({ roomCode: 'CINZAS', playerName: 'Kaique' })
    socket.triggerServerEvent('room:session', {
      roomCode: 'CINZAS',
      playerId: 'p1',
      sessionToken: 'tok-reconn',
    })
    socket.triggerServerEvent('room:lobby_state', createFixtureLobbyState())

    socket.clearEmitted()

    socket.triggerServerEvent('disconnect', 'transport close')
    socket.triggerIoEvent('reconnect_attempt', 2)

    const duringReconnect = adapter.getSnapshot()
    assert.equal(duringReconnect.status, 'reconnecting')
    assert.equal(duringReconnect.reconnectAttempt, 2)
    assert.equal(duringReconnect.lobby?.roomCode, 'CINZAS')
    assert.equal(duringReconnect.playerId, 'p1')

    socket.triggerServerEvent('connect')

    const afterReconnect = adapter.getSnapshot()
    assert.equal(afterReconnect.status, 'connected')
    assert.equal(afterReconnect.reconnectAttempt, 0)
    assert.equal(afterReconnect.isSyncing, true)

    assert.deepEqual(socket.emitted, [
      {
        event: 'room:join',
        payload: {
          roomCode: 'CINZAS',
          playerName: 'Kaique',
          sessionToken: 'tok-reconn',
        },
      },
      {
        event: 'room:request_sync',
        payload: { roomCode: 'CINZAS' },
      },
    ])

    adapter.dispose()
  })
})

describe('lobbyRules — prontidão para iniciar partida e personagens únicos', () => {
  it('expõe exatamente os cenários de 0 a 4', () => {
    assert.deepEqual(
      DEFAULT_SCENARIOS.map(scenario => scenario.id),
      ['0', '1', '2', '3', '4'],
    )
  })

  it('habilita iniciar partida apenas para host com assentos conectados prontos e personagens únicos', () => {
    const readySeats: readonly LobbySeat[] = [
      {
        playerId: 'p1',
        playerName: 'Kaique',
        characterId: 'aldren',
        ready: true,
        connected: true,
      },
      {
        playerId: 'p2',
        playerName: 'Helena',
        characterId: 'liria',
        ready: true,
        connected: true,
      },
    ]

    const lobby = createFixtureLobbyState({
      hostPlayerId: 'p1',
      seats: readySeats,
      started: false,
    })

    const hostResult = evaluateStartMatchEligibility(lobby, 'p1')
    assert.equal(hostResult.canStart, true)
    assert.deepEqual(hostResult.reasons, [])
    assert.equal(hostResult.primaryMessage, null)

    const guestResult = evaluateStartMatchEligibility(lobby, 'p2')
    assert.equal(guestResult.canStart, false)
    assert.ok(guestResult.reasons.includes('not_host'))
  })

  it('bloqueia quando falta personagem, há personagem duplicado ou alguém não está pronto', () => {
    const missingCharacterLobby = createFixtureLobbyState({
      seats: [
        {
          playerId: 'p1',
          playerName: 'Kaique',
          characterId: 'aldren',
          ready: true,
          connected: true,
        },
        {
          playerId: 'p2',
          playerName: 'Helena',
          characterId: null,
          ready: true,
          connected: true,
        },
      ],
    })
    assert.ok(
      evaluateStartMatchEligibility(missingCharacterLobby, 'p1').reasons.includes(
        'missing_character',
      ),
    )

    const duplicateCharacterLobby = createFixtureLobbyState({
      seats: [
        {
          playerId: 'p1',
          playerName: 'Kaique',
          characterId: 'aldren',
          ready: true,
          connected: true,
        },
        {
          playerId: 'p2',
          playerName: 'Helena',
          characterId: 'aldren',
          ready: true,
          connected: true,
        },
      ],
    })
    assert.ok(
      evaluateStartMatchEligibility(duplicateCharacterLobby, 'p1').reasons.includes(
        'duplicate_character',
      ),
    )

    const unreadyLobby = createFixtureLobbyState({
      seats: [
        {
          playerId: 'p1',
          playerName: 'Kaique',
          characterId: 'aldren',
          ready: true,
          connected: true,
        },
        {
          playerId: 'p2',
          playerName: 'Helena',
          characterId: 'liria',
          ready: false,
          connected: true,
        },
      ],
    })
    assert.ok(
      evaluateStartMatchEligibility(unreadyLobby, 'p1').reasons.includes(
        'players_not_ready',
      ),
    )
  })

  it('bloqueia início duplicado quando started=true ou starting=true e identifica dono de personagem', () => {
    const readyLobby = createFixtureLobbyState({
      seats: [
        {
          playerId: 'p1',
          playerName: 'Kaique',
          characterId: 'aldren',
          ready: true,
          connected: true,
        },
      ],
    })

    assert.ok(
      evaluateStartMatchEligibility(readyLobby, 'p1', {
        starting: true,
      }).reasons.includes('starting_in_progress'),
    )
    assert.ok(
      evaluateStartMatchEligibility(
        { ...readyLobby, started: true },
        'p1',
      ).reasons.includes('already_started'),
    )

    assert.equal(getCharacterOwnerSeat(readyLobby.seats, 'aldren')?.playerId, 'p1')
    assert.equal(isCharacterTakenByOther(readyLobby.seats, 'aldren', 'p1'), false)
    assert.equal(isCharacterTakenByOther(readyLobby.seats, 'aldren', 'p2'), true)
  })
})
