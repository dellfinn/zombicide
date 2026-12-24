import type { ScenarioNumber } from "../../../../packages/engine/scenarios";
import type {
  AntialiasSetting,
  FpsLimitSetting,
  GameSettings,
  GraphicsQuality,
  MaxDprSetting,
  ReducedMotionSetting,
} from "../gameSettings";

export function isGraphicsQuality(value: string): value is GraphicsQuality {
  return value === "low" || value === "medium" || value === "high";
}

export function parseFpsLimitOption(value: string): FpsLimitSetting | null {
  if (value === "auto") return "auto";
  const parsed = Number(value);
  if (parsed === 30 || parsed === 60 || parsed === 90 || parsed === 120) return parsed;
  return null;
}

export function parseMaxDprOption(value: string): MaxDprSetting | null {
  if (value === "auto") return "auto";
  const parsed = Number(value);
  if (parsed === 1 || parsed === 1.25 || parsed === 1.5 || parsed === 2) return parsed;
  return null;
}

export function isAntialiasSetting(value: string): value is AntialiasSetting {
  return value === "auto" || value === "on" || value === "off";
}

export function isReducedMotionSetting(value: string): value is ReducedMotionSetting {
  return value === "system" || value === "on" || value === "off";
}

export type SettingsModalTab = "menu" | "settings";

export interface ScenarioQuickOption {
  readonly id: string;
  readonly number: ScenarioNumber;
  readonly name: string;
  readonly tileCount: number;
}

export interface GameSettingsModalProps {
  readonly isOpen: boolean;
  readonly initialTab?: SettingsModalTab;
  readonly showTableMenu?: boolean;
  readonly settings: GameSettings;
  readonly scenarios?: readonly ScenarioQuickOption[];
  readonly activeScenarioNumber?: ScenarioNumber;
  readonly isMultiplayerRoom?: boolean;
  readonly onScenarioChange?: (scenario: ScenarioNumber) => void;
  readonly onRestartSolo?: () => void;
  readonly onGoHome?: () => void;
  readonly onGoSoloSetup?: () => void;
  readonly onGoMultiplayer?: () => void;
  readonly onGoGrimoire?: () => void;
  readonly onGoDebugStudio?: () => void;
  readonly onUpdateSettings: (patch: Partial<GameSettings>) => void;
  readonly onClose: () => void;
}
