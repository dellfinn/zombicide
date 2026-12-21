import type {
  NoiseIntensityTier,
  NoiseTokenVisualState,
  SpawnZoneVariant,
  SpawnZoneVisualState,
} from "./types";

export function getNoiseTokenVisualState(count: number): NoiseTokenVisualState {
  const normalized = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  let intensityTier: NoiseIntensityTier = "silent";
  let ringColor = "#5a5650";
  let accentColor = "#9b9182";
  let emissiveIntensity = 0.05;

  if (normalized >= 5) {
    intensityTier = "high";
    ringColor = "#d4503a";
    accentColor = "#ff8b5e";
    emissiveIntensity = 0.55;
  } else if (normalized >= 3) {
    intensityTier = "medium";
    ringColor = "#d98a36";
    accentColor = "#f4be66";
    emissiveIntensity = 0.35;
  } else if (normalized >= 1) {
    intensityTier = "low";
    ringColor = "#b8944f";
    accentColor = "#e3c782";
    emissiveIntensity = 0.2;
  }

  return {
    count: normalized,
    visible: normalized > 0,
    badgeText: normalized > 99 ? "99+" : String(normalized),
    intensityTier,
    baseColor: "#2c2520",
    ringColor,
    accentColor,
    emissiveIntensity,
  };
}

const ACTIVE_SPAWN_STATES: Readonly<Record<SpawnZoneVariant, SpawnZoneVisualState>> = {
  necromancer: {
    active: true,
    variant: "necromancer",
    baseColor: "#2b1e33",
    runeColor: "#b366ff",
    emissiveColor: "#7a2ec9",
    emissiveIntensity: 0.85,
    pulseSpeed: 2.2,
    label: "Invasão do Necromante",
  },
  breach: {
    active: true,
    variant: "breach",
    baseColor: "#351c1a",
    runeColor: "#ff5d47",
    emissiveColor: "#c92b1a",
    emissiveIntensity: 0.9,
    pulseSpeed: 2.6,
    label: "Fenda de invasão ativa",
  },
  standard: {
    active: true,
    variant: "standard",
    baseColor: "#331c1e",
    runeColor: "#d9483b",
    emissiveColor: "#9e231c",
    emissiveIntensity: 0.72,
    pulseSpeed: 1.9,
    label: "Zona de invasão ativa",
  },
};

export function getSpawnZoneVisualState(
  active: boolean,
  variant: SpawnZoneVariant = "standard",
): SpawnZoneVisualState {
  if (!active) {
    return {
      active: false,
      variant,
      baseColor: "#363335",
      runeColor: "#5c575c",
      emissiveColor: "#1f1d20",
      emissiveIntensity: 0.04,
      pulseSpeed: 0,
      label: "Zona de invasão inativa",
    };
  }
  return { ...ACTIVE_SPAWN_STATES[variant] };
}
