import type {
  CharacterOption,
  LobbySeat,
  RoomLobbyStateEvent,
  ScenarioOption,
  StartMatchBlockReason,
  StartMatchEligibility,
  StartMatchEligibilityOptions,
} from './types'

export const DEFAULT_SCENARIOS: readonly ScenarioOption[] = [
  {
    id: '0',
    index: 0,
    name: 'Dança Macabra',
    tileCount: 2,
    summary: 'Introdução compacta com duas peças para aquecer o grupo.',
  },
  {
    id: '1',
    index: 1,
    name: 'A Grande Caçada',
    tileCount: 4,
    summary: 'Quatro peças interligadas com foco em coordenação de rota.',
  },
  {
    id: '2',
    index: 2,
    name: 'O Livro Negro',
    tileCount: 4,
    summary: 'Incursão em busca do tomo proibido sob pressão crescente.',
  },
  {
    id: '3',
    index: 3,
    name: 'Os Pastores',
    tileCount: 6,
    summary: 'Mapa amplo de seis peças exigindo divisão tática da companhia.',
  },
  {
    id: '4',
    index: 4,
    name: 'Fome',
    tileCount: 6,
    summary: 'Sobrevivência intensa em seis peças com recursos escassos.',
  },
]

export const DEFAULT_CHARACTERS: readonly CharacterOption[] = [
  {
    id: 'aldren',
    name: 'Aldren',
    role: 'Cavaleiro',
    summary: 'Guarda firme na linha de frente; protege aliados na mesma zona.',
  },
  {
    id: 'liria',
    name: 'Líria',
    role: 'Patrulheira',
    summary: 'Olhar aguçado à distância; precisa com arco em corredores longos.',
  },
  {
    id: 'baldric',
    name: 'Baldric',
    role: 'Mago',
    summary: 'Conjurador versátil para controle de área e suporte arcano.',
  },
  {
    id: 'clovis',
    name: 'Clovis',
    role: 'Espadachim',
    summary: 'Combatente ágil especializado em encontros corpo a corpo.',
  },
  {
    id: 'nelia',
    name: 'Nélia',
    role: 'Batedora',
    summary: 'Exploração rápida de portas, busca de suprimentos e flanqueio.',
  },
  {
    id: 'samson',
    name: 'Samson',
    role: 'Ferreiro',
    summary: 'Resistente em combate pesado, ideal para segurar passagens.',
  },
]

const BLOCK_MESSAGES: Readonly<Record<StartMatchBlockReason, string>> = {
  no_lobby: 'Conecte-se a uma sala para iniciar a partida.',
  already_started: 'A partida já foi iniciada.',
  starting_in_progress: 'Iniciando partida...',
  not_host: 'Apenas o host da sala pode iniciar a partida.',
  insufficient_players: 'Aguardando jogadores conectados suficientes.',
  missing_character: 'Todos os jogadores conectados precisam escolher um personagem.',
  duplicate_character: 'Cada jogador deve escolher um personagem diferente.',
  players_not_ready: 'Aguardando todos os jogadores marcarem "Pronto".',
}

export function getCharacterOwnerSeat(
  seats: readonly LobbySeat[],
  characterId: string,
): LobbySeat | undefined {
  return seats.find(seat => seat.characterId === characterId)
}

export function isCharacterTakenByOther(
  seats: readonly LobbySeat[],
  characterId: string,
  currentPlayerId: string | null,
): boolean {
  const owner = getCharacterOwnerSeat(seats, characterId)
  if (!owner) {
    return false
  }
  return owner.playerId !== currentPlayerId
}

export function resolveCharacterOptions(
  availableCharacterIds: readonly string[],
  catalog: readonly CharacterOption[] = DEFAULT_CHARACTERS,
): readonly CharacterOption[] {
  const byId = new Map<string, CharacterOption>()
  for (const item of catalog) {
    byId.set(item.id.toLowerCase(), item)
  }

  if (availableCharacterIds.length === 0) {
    return catalog
  }

  return availableCharacterIds.map(id => {
    const found = byId.get(id.toLowerCase())
    if (found) {
      return {
        ...found,
        id,
      }
    }
    const label = id.length > 0 ? id[0].toUpperCase() + id.slice(1) : id
    return {
      id,
      name: label,
      role: 'Sobrevivente',
      summary: 'Sobrevivente disponível nesta sala.',
    }
  })
}

export function evaluateStartMatchEligibility(
  lobby: RoomLobbyStateEvent | null,
  currentPlayerId: string | null,
  options?: StartMatchEligibilityOptions,
): StartMatchEligibility {
  const minPlayers = Math.max(1, options?.minPlayers ?? 1)
  const starting = options?.starting ?? false
  const reasons: StartMatchBlockReason[] = []

  if (!lobby) {
    return {
      canStart: false,
      reasons: ['no_lobby'],
      primaryMessage: BLOCK_MESSAGES.no_lobby,
    }
  }

  if (lobby.started) {
    reasons.push('already_started')
  }

  if (starting) {
    reasons.push('starting_in_progress')
  }

  if (!currentPlayerId || lobby.hostPlayerId !== currentPlayerId) {
    reasons.push('not_host')
  }

  const connectedSeats = lobby.seats.filter(seat => seat.connected)

  if (connectedSeats.length < minPlayers) {
    reasons.push('insufficient_players')
  }

  const hasMissingCharacter = connectedSeats.some(
    seat => !seat.characterId || seat.characterId.trim().length === 0,
  )
  if (connectedSeats.length > 0 && hasMissingCharacter) {
    reasons.push('missing_character')
  }

  const seenCharacters = new Set<string>()
  let hasDuplicateCharacter = false
  for (const seat of connectedSeats) {
    if (!seat.characterId) {
      continue
    }
    const normalizedId = seat.characterId.trim().toLowerCase()
    if (seenCharacters.has(normalizedId)) {
      hasDuplicateCharacter = true
      break
    }
    seenCharacters.add(normalizedId)
  }
  if (hasDuplicateCharacter) {
    reasons.push('duplicate_character')
  }

  const hasUnreadyPlayer = connectedSeats.some(seat => !seat.ready)
  if (connectedSeats.length > 0 && hasUnreadyPlayer) {
    reasons.push('players_not_ready')
  }

  const primaryMessage = reasons.length > 0 ? BLOCK_MESSAGES[reasons[0]] : null

  return {
    canStart: reasons.length === 0,
    reasons,
    primaryMessage,
  }
}
