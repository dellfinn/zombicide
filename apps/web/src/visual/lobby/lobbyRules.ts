import type {
  CharacterOption,
  LobbySeat,
  RoomLobbyStateEvent,
  ScenarioOption,
  StartMatchBlockReason,
  StartMatchEligibility,
  StartMatchEligibilityOptions,
} from "./types";

export const DEFAULT_SCENARIOS: readonly ScenarioOption[] = [
  {
    id: "0",
    index: 0,
    name: "Dança Macabra",
    tileCount: 2,
    summary: "Introdução compacta com duas peças para aquecer o grupo.",
  },
  {
    id: "1",
    index: 1,
    name: "A Grande Caçada",
    tileCount: 4,
    summary: "Quatro peças interligadas com foco em coordenação de rota.",
  },
  {
    id: "2",
    index: 2,
    name: "O Livro Negro",
    tileCount: 4,
    summary: "Incursão em busca do tomo proibido sob pressão crescente.",
  },
  {
    id: "3",
    index: 3,
    name: "Os Pastores",
    tileCount: 6,
    summary: "Mapa amplo de seis peças exigindo divisão tática da companhia.",
  },
  {
    id: "4",
    index: 4,
    name: "Fome",
    tileCount: 6,
    summary: "Sobrevivência intensa em seis peças com recursos escassos.",
  },
  {
    id: "5",
    index: 5,
    name: "A Comendadoria",
    tileCount: 6,
    summary: "Quest 5 (Médio): abra a passagem secreta sob a comendadoria e alcance a saída.",
  },
  {
    id: "6",
    index: 6,
    name: "Oculto nas Trevas",
    tileCount: 6,
    summary: "Quest 6 (Médio): atravesse o território dos necromantes até a zona de saída.",
  },
  {
    id: "7",
    index: 7,
    name: "Trilha dos Mortos",
    tileCount: 6,
    summary: "Quest 7 (Médio): interrompa o ritual e escolte os artefatos ao destino.",
  },
  {
    id: "8",
    index: 8,
    name: "O Templo Maligno",
    tileCount: 6,
    summary: "Quest 8 (Difícil): conquiste as armas do cofre e purifique o templo.",
  },
  {
    id: "9",
    index: 9,
    name: "O Abismo",
    tileCount: 6,
    summary: "Quest 9 (Difícil): atraia a horda para o abismo na peça 1V e sele-o com fogo.",
  },
  {
    id: "10",
    index: 10,
    name: "Prova de Fogo",
    tileCount: 9,
    summary: "Quest 10 (Difícil): mapa completo de 9 peças para derrotar a Abominação selada.",
  },
];

export const DEFAULT_CHARACTERS: readonly CharacterOption[] = [
  {
    id: "clovis",
    name: "Clovis",
    role: "Paladino",
    summary: "Espadachim da linha de frente; pode equipar Escudo no slot de Corpo.",
  },
  {
    id: "nelly",
    name: "Nelly",
    role: "Batedora",
    summary: "Movimento ágil pela cidade; pode equipar Adaga no slot de Corpo.",
  },
  {
    id: "baldric",
    name: "Baldric",
    role: "Mago",
    summary: "Conjurador arcano versátil; pode equipar Espada no slot de Corpo.",
  },
  {
    id: "ann",
    name: "Ann",
    role: "Irmã de Batalha",
    summary: "Sede de sangue em combate corpo a corpo; pode equipar Adaga no Corpo.",
  },
  {
    id: "samson",
    name: "Samson",
    role: "Ferreiro Anão",
    summary: "Pele de Ferro resistente; pode equipar Escudo no slot de Corpo.",
  },
  {
    id: "silas",
    name: "Silas",
    role: "Arqueiro Elfo",
    summary: "Precisão letal à distância; pode equipar Espada no slot de Corpo.",
  },
];

const BLOCK_MESSAGES: Readonly<Record<StartMatchBlockReason, string>> = {
  no_lobby: "Conecte-se a uma sala para iniciar a partida.",
  already_started: "A partida já foi iniciada.",
  starting_in_progress: "Iniciando partida...",
  not_host: "Apenas o host da sala pode iniciar a partida.",
  insufficient_players: "Aguardando jogadores conectados suficientes.",
  missing_character: "Todos os jogadores conectados precisam escolher um personagem.",
  duplicate_character: "Cada jogador deve escolher um personagem diferente.",
  players_not_ready: 'Aguardando todos os jogadores marcarem "Pronto".',
};

export function getCharacterOwnerSeat(
  seats: readonly LobbySeat[],
  characterId: string,
): LobbySeat | undefined {
  return seats.find((seat) => seat.characterId === characterId);
}

export function isCharacterTakenByOther(
  seats: readonly LobbySeat[],
  characterId: string,
  currentPlayerId: string | null,
): boolean {
  const owner = getCharacterOwnerSeat(seats, characterId);
  if (!owner) {
    return false;
  }
  return owner.playerId !== currentPlayerId;
}

export function resolveCharacterOptions(
  availableCharacterIds: readonly string[],
  catalog: readonly CharacterOption[] = DEFAULT_CHARACTERS,
): readonly CharacterOption[] {
  const byId = new Map<string, CharacterOption>();
  for (const item of catalog) {
    byId.set(item.id.toLowerCase(), item);
  }

  if (availableCharacterIds.length === 0) {
    return catalog;
  }

  return availableCharacterIds.map((id) => {
    const found = byId.get(id.toLowerCase());
    if (found) {
      return {
        ...found,
        id,
      };
    }
    const label = id.length > 0 ? id[0].toUpperCase() + id.slice(1) : id;
    return {
      id,
      name: label,
      role: "Sobrevivente",
      summary: "Sobrevivente disponível nesta sala.",
    };
  });
}

export function evaluateStartMatchEligibility(
  lobby: RoomLobbyStateEvent | null,
  currentPlayerId: string | null,
  options?: StartMatchEligibilityOptions,
): StartMatchEligibility {
  const minPlayers = Math.max(1, options?.minPlayers ?? 1);
  const starting = options?.starting ?? false;
  const reasons: StartMatchBlockReason[] = [];

  if (!lobby) {
    return {
      canStart: false,
      reasons: ["no_lobby"],
      primaryMessage: BLOCK_MESSAGES.no_lobby,
    };
  }

  if (lobby.started) {
    reasons.push("already_started");
  }

  if (starting) {
    reasons.push("starting_in_progress");
  }

  if (
    currentPlayerId === null ||
    currentPlayerId === "" ||
    lobby.hostPlayerId !== currentPlayerId
  ) {
    reasons.push("not_host");
  }

  const connectedSeats = lobby.seats.filter((seat) => seat.connected);

  if (connectedSeats.length < minPlayers) {
    reasons.push("insufficient_players");
  }

  const hasMissingCharacter = connectedSeats.some(
    (seat) => seat.characterId === null || seat.characterId.trim().length === 0,
  );
  if (connectedSeats.length > 0 && hasMissingCharacter) {
    reasons.push("missing_character");
  }

  const seenCharacters = new Set<string>();
  let hasDuplicateCharacter = false;
  for (const seat of connectedSeats) {
    if (seat.characterId === null || seat.characterId === "") {
      continue;
    }
    const normalizedId = seat.characterId.trim().toLowerCase();
    if (seenCharacters.has(normalizedId)) {
      hasDuplicateCharacter = true;
      break;
    }
    seenCharacters.add(normalizedId);
  }
  if (hasDuplicateCharacter) {
    reasons.push("duplicate_character");
  }

  const hasUnreadyPlayer = connectedSeats.some((seat) => !seat.ready);
  if (connectedSeats.length > 0 && hasUnreadyPlayer) {
    reasons.push("players_not_ready");
  }

  const primaryMessage = reasons.length > 0 ? BLOCK_MESSAGES[reasons[0]] : null;

  return {
    canStart: reasons.length === 0,
    reasons,
    primaryMessage,
  };
}
