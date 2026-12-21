export type DangerLevel = "blue" | "yellow" | "orange" | "red";

export interface DangerMeta {
  readonly level: DangerLevel;
  readonly label: string;
  readonly colorHex: string;
  readonly rangeText: string;
}

export const DANGER_META: Readonly<Record<DangerLevel, DangerMeta>> = {
  blue: { level: "blue", label: "Azul", colorHex: "#3b82f6", rangeText: "0–6 XP" },
  yellow: { level: "yellow", label: "Amarelo", colorHex: "#eab308", rangeText: "7–18 XP" },
  orange: { level: "orange", label: "Laranja", colorHex: "#f97316", rangeText: "19–42 XP" },
  red: { level: "red", label: "Vermelho", colorHex: "#dc2626", rangeText: "43+ XP" },
};

/**
 * Converte XP (0–43+) no Nível de Perigo oficial do Zombicide: Black Plague.
 */
export function resolveDangerLevelFromXp(xp: number): DangerLevel {
  if (xp >= 43) return "red";
  if (xp >= 19) return "orange";
  if (xp >= 7) return "yellow";
  return "blue";
}

/**
 * Calcula a posição percentual (0–100) do marcador na trilha de perigo 0–43.
 */
export function computeDangerTrackPercent(xp: number): number {
  const clamped = Math.max(0, Math.min(43, xp));
  return Number(((clamped / 43) * 100).toFixed(2));
}

export interface ClassifiedDieResult {
  readonly value: number;
  readonly success: boolean;
}

/**
 * Classifica uma lista de dados contra o limiar de precisão ou armadura (ex.: 4+).
 */
export function classifyRollOutcomes(
  rolls: readonly number[],
  threshold: number,
): readonly ClassifiedDieResult[] {
  return rolls.map((value) => ({
    value,
    success: value >= threshold,
  }));
}
