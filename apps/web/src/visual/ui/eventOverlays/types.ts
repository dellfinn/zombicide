import type { DangerLevel } from "../uiKitHelpers";

export type Die3DVariant = "hit" | "miss" | "blocked" | "wound";

export type SpawnCardSilhouetteKind = "walker" | "runner" | "fatty" | "abomination" | "necromancer";

export interface SpawnCardData {
  readonly cardCode: string;
  readonly title?: string;
  readonly rows: Readonly<Record<DangerLevel, string>>;
  readonly rowEnemies?: Readonly<Record<DangerLevel, SpawnCardSilhouetteKind | null>>;
}

export interface SpawnCardOverlayProps {
  readonly activeLevel: DangerLevel;
  readonly zoneLabel: string;
  readonly cards: readonly SpawnCardData[];
  readonly multiplier?: 1 | 2 | 4;
  /**
   * 'combined' (padrão): exibe carta Entrada em Dobro + cartas alvo juntas.
   * 'origin': exibe somente a carta Entrada em Dobro na zona de origem (0 zumbis ali).
   * 'target': exibe somente as cartas recebidas em dobro na zona destino com selo ×2/×4.
   */
  readonly doubleSpawnStage?: "origin" | "target" | "combined";
  readonly onContinue?: () => void;
}

export interface ExtraActivationBannerProps {
  readonly zombieTypeLabel: string;
  readonly reason?: string;
  readonly onDismiss?: () => void;
}

export interface NecromancerSpawnOverlayProps {
  readonly zoneLabel: string;
  readonly bonusEscortText: string;
  readonly activeNecromancersCount?: number;
  readonly onConfirm?: () => void;
}

export interface SearchRevealOverlayProps {
  readonly itemId?: string;
  readonly itemName: string;
  readonly categoryLabel: string;
  readonly imageSrc?: string;
  readonly isTrapAaahh?: boolean;
  readonly stats?: {
    readonly range: string;
    readonly dice: string;
    readonly accuracy: string;
    readonly damage: string;
  };
  readonly description?: string;
  readonly onEquipHand?: () => void;
  readonly onStoreBackpack?: () => void;
  readonly onDiscard?: () => void;
}

export interface CombatDiceOverlayProps {
  readonly attackerName: string;
  readonly weaponName: string;
  readonly accuracy: number;
  readonly rolls: readonly number[];
  readonly xpGained?: number;
  readonly onClose?: () => void;
}

export interface ArmorRollOverlayProps {
  readonly survivorName: string;
  readonly armorTarget: number;
  readonly rolls: readonly number[];
  readonly currentHealth?: number;
  readonly canRerollWithShield?: boolean;
  readonly onRerollShield?: () => void;
  readonly onAccept?: () => void;
}
