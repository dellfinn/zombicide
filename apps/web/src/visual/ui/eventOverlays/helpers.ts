import type { DangerLevel } from "../uiKitHelpers";
import type { SpawnCardSilhouetteKind } from "./types";

export const PIP_POSITIONS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[50, 50]],
  2: [
    [34, 34],
    [66, 66],
  ],
  3: [
    [34, 34],
    [50, 50],
    [66, 66],
  ],
  4: [
    [34, 34],
    [66, 34],
    [34, 66],
    [66, 66],
  ],
  5: [
    [34, 34],
    [66, 34],
    [50, 50],
    [34, 66],
    [66, 66],
  ],
  6: [
    [34, 30],
    [66, 30],
    [34, 50],
    [66, 50],
    [34, 70],
    [66, 70],
  ],
};

export function clampDieValue(value: number): number {
  return Math.max(1, Math.min(6, Math.round(value)));
}

export function getDiePipPositions(value: number): readonly (readonly [number, number])[] {
  const clamped = clampDieValue(value);
  return PIP_POSITIONS[clamped] ?? PIP_POSITIONS[1];
}

/** Ordem oficial da carta física de Zombicide (topo → base): Vermelho, Laranja, Amarelo, Azul */
export const OFFICIAL_BANDS_ORDER: readonly DangerLevel[] = ["red", "orange", "yellow", "blue"];

export function formatCardStamp(cardCode: string): string {
  const digits = cardCode.match(/\d+/)?.[0];
  return digits !== undefined && digits !== "" ? `#${digits}` : `#${cardCode}`;
}

export function inferSilhouetteFromText(text: string): SpawnCardSilhouetteKind | null {
  const normalized = text.toLowerCase();
  if (
    normalized.includes("nenhum") ||
    normalized.includes("nada") ||
    normalized.includes("still cool") ||
    normalized.includes("double spawn") ||
    normalized.includes("entrada em dobro")
  ) {
    return null;
  }
  if (normalized.includes("abomina")) return "abomination";
  if (normalized.includes("necromant")) return "necromancer";
  if (normalized.includes("balofo") || normalized.includes("fatty")) return "fatty";
  if (normalized.includes("corredor") || normalized.includes("runner")) return "runner";
  if (normalized.includes("lerdo") || normalized.includes("walker")) return "walker";
  return null;
}
