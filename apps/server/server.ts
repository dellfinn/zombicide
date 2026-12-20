import sirv from 'sirv'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { createGame, join, leave, act, snapshot, type Game } from '../../packages/engine/engine.ts'
import { RoomManager, attachMultiplayerHandlers } from './src/index.ts'

export function createHost() {
  const assets = process.env.WEB_DIST ? sirv(process.env.WEB_DIST, { single: true }) : null
  const http = createServer((req, res) => {
    if (req.url !== '/health') {
      if (assets) return assets(req, res)
      return res.writeHead(404).end()
    }
    res.writeHead(200, {'Content-Type':'application/json'}).end('{"ok":true}')
  })
  const io = new Server(http, {
    cors: { origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173' },
    maxHttpBufferSize: 16384
  })

  // Novo gerenciador autoritativo de salas, sessões persistentes e partidas completas (C05 / C12)
  const roomManager = new RoomManager()
  attachMultiplayerHandlers(io, roomManager)

  // Compatibilidade preservada com o protocolo legado usado em server.test.ts
  const rooms = new Map<string, Game>()
  io.on('connection', socket => {
    let room = ''
    socket.on('join', payload => {
      const name = payload?.room
      if (room || typeof name !== 'string' || !/^[a-z0-9-]{3,32}$/i.test(name)) {
        return socket.emit('denied', 'Sala inválida ou já conectada')
      }
      const key = 'game:' + name.toLowerCase()
      const game = rooms.get(key) ?? createGame()
      try {
        join(game, socket.id)
      } catch (error) {
        return socket.emit('denied', (error as Error).message)
      }
      rooms.set(key, game)
      room = key
      socket.join(room)
      io.to(room).emit('state', snapshot(game))
    })
    socket.on('action', payload => {
      const game = rooms.get(room)
      if (!game) return socket.emit('denied', 'Entre em uma sala')
      try {
        act(game, socket.id, payload)
      } catch (error) {
        socket.emit('denied', (error as Error).message)
        return socket.emit('state', snapshot(game))
      }
      io.to(room).emit('state', snapshot(game))
    })
    socket.on('disconnect', () => {
      const game = rooms.get(room)
      if (!game) return
      leave(game, socket.id)
      if (!game.players.length) rooms.delete(room)
      else io.to(room).emit('state', snapshot(game))
    })
  })
  return {http, io, roomManager}
}
