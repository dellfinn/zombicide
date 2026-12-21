import { createSeededRandom, type RandomSource } from "../random/index.ts";
import {
  PERSISTENCE_SCHEMA_VERSION,
  type PersistedMatchSnapshot,
  type RngCheckpoint,
} from "./types.ts";

export interface TrackedRandom {
  readonly next: RandomSource;
  readonly checkpoint: () => RngCheckpoint;
}

/**
 * Cria um gerador determinístico rastreável cuja posição exata (`callsConsumed`)
 * pode ser serializada e restaurada sem repetir sorteios após reinício (C12).
 */
export function createTrackedSeededRandom(seed: number, initialCallsConsumed = 0): TrackedRandom {
  if (!Number.isInteger(seed)) {
    throw new TypeError(`Semente de RNG inválida: ${seed}`);
  }
  if (!Number.isInteger(initialCallsConsumed) || initialCallsConsumed < 0) {
    throw new Error(`Contador de chamadas RNG inválido: ${initialCallsConsumed}`);
  }

  const base = createSeededRandom(seed);
  for (let i = 0; i < initialCallsConsumed; i++) {
    base();
  }

  let callsConsumed = initialCallsConsumed;
  return {
    next: () => {
      callsConsumed++;
      return base();
    },
    checkpoint: () => ({ seed, callsConsumed }),
  };
}

export function serializeMatchSnapshot(snapshot: PersistedMatchSnapshot): string {
  if (snapshot.schemaVersion !== PERSISTENCE_SCHEMA_VERSION) {
    throw new Error(`Versão de esquema não suportada para serialização: ${snapshot.schemaVersion}`);
  }
  return JSON.stringify(snapshot);
}

function assertValidSnapshotCandidate(parsed: unknown): asserts parsed is PersistedMatchSnapshot {
  if (parsed === null || typeof parsed !== "object") {
    throw new Error("Snapshot inválido: raiz deve ser um objeto.");
  }

  const candidate = parsed as Partial<PersistedMatchSnapshot>;
  if (candidate.schemaVersion !== PERSISTENCE_SCHEMA_VERSION) {
    throw new Error(
      `Versão de esquema incompatível: esperado ${PERSISTENCE_SCHEMA_VERSION}, recebido ${String(candidate.schemaVersion)}.`,
    );
  }

  if (
    !candidate.match ||
    typeof candidate.match !== "object" ||
    typeof candidate.match.matchId !== "string" ||
    typeof candidate.match.roomCode !== "string" ||
    typeof candidate.match.scenarioId !== "string" ||
    typeof candidate.match.revision !== "number" ||
    typeof candidate.match.round !== "number"
  ) {
    throw new Error("Snapshot inválido: metadados obrigatórios de match ausentes.");
  }

  if (
    !candidate.rng ||
    typeof candidate.rng.seed !== "number" ||
    typeof candidate.rng.callsConsumed !== "number" ||
    candidate.rng.callsConsumed < 0
  ) {
    throw new Error("Snapshot inválido: estado de RNG ausente ou corrompido.");
  }

  if (!candidate.reservesByType || typeof candidate.reservesByType !== "object") {
    throw new Error("Snapshot inválido: reservas por tipo ausentes.");
  }

  if (!Array.isArray(candidate.processedCommandIds)) {
    throw new TypeError("Snapshot inválido: processedCommandIds deve ser uma lista.");
  }
}

export function deserializeMatchSnapshot(rawJson: string): PersistedMatchSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Snapshot JSON corrompido ou inválido.");
  }

  assertValidSnapshotCandidate(parsed);
  return structuredClone(parsed);
}
