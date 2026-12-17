export const arsenal = ['Foice', 'Lanterna', 'Virote', 'Elixir', 'Broquel', 'Sino']
export const supply = 12
export const capacity = 4

export function createGame(random = Math.random) {
  const deck = Array.from({length: 24}, (_, i) => arsenal[i % arsenal.length])
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return {
    deck,
    players: [] as {id:string, hand:string[]}[],
    enemies: Array<number>(9).fill(0),
    reserve: supply,
    active: '',
    revision: 0,
    drawn: false
  }
}
export type Game = ReturnType<typeof createGame>

export function snapshot({deck, ...state}: Game) {
  return structuredClone({...state, remaining: deck.length})
}

export function join(game: Game, id: string) {
  if (game.players.some(p => p.id === id)) return
  if (game.players.length >= capacity) throw Error('Sala cheia')
  if (game.deck.length < 2) throw Error('Faltam cartas iniciais')
  game.players.push({id, hand: game.deck.splice(0, 2)})
  game.active ||= id
  game.revision++
}

export function leave(game: Game, id: string) {
  const i = game.players.findIndex(p => p.id === id)
  if (i < 0) return
  const [player] = game.players.splice(i, 1)
  game.deck.push(...player.hand)
  if (id === game.active) {
    game.active = (game.players[i] ?? game.players[0])?.id ?? ''
    game.drawn = false
  }
  game.revision++
}

export function act(game: Game, id: string, command: unknown) {
  const index = game.players.findIndex(p => p.id === id)
  if (index < 0 || id !== game.active) throw Error('Fora do turno')
  if (!command || typeof command !== 'object' || !('revision' in command)
    || command.revision !== game.revision) throw Error('Estado desatualizado')
  if (!('type' in command)) throw Error('Comando inválido')
  switch (command.type) {
    case 'draw': {
      if (game.drawn) throw Error('Compra já realizada')
      const card = game.deck.shift()
      if (!card) throw Error('Baralho esgotado')
      game.players[index].hand.push(card)
      game.drawn = true
      break
    }
    case 'end':
      game.active = game.players[(index + 1) % game.players.length].id
      game.drawn = false
      if (game.reserve > 0) {
        const gate = [0, 2, 8, 6][(supply - game.reserve) % 4]
        game.enemies[gate]++
        game.reserve--
      }
      break
    default: throw Error('Comando inválido')
  }
  game.revision++
}
