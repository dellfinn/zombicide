import type { ScenarioNumber } from "../../../../packages/engine/scenarios";
import type { GameSettings, GraphicsQuality } from "../gameSettings";

export function isGraphicsQuality(value: string): value is GraphicsQuality {
  return value === "low" || value === "medium" || value === "high";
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
