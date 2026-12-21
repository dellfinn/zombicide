import { ChevronLeft, ChevronRight, Crosshair, Dices, Footprints, Skull, Volume2 } from "../icons";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../packages/engine/scenarios";
import { EquipmentCardArt } from "./EquipmentCardArt";
import { formatCharacterSheet, selectSurvivorSheet } from "./formatters";
import { formatItemSummaryText } from "./itemDetails";
import { getEquipmentCardStats, getSurvivorCardAsset } from "./survivorCardAssets";
import styles from "./CharacterSheetPanel.module.css";
import type { CharacterSheetPanelProps, DangerLevel, EquippedItemView } from "./types";

const XP_TICKS = Array.from({ length: 44 }, (_, i) => i);
const WOUND_HOLES = [0, 1, 2, 3] as const;

function dangerRank(level: DangerLevel): number {
  switch (level) {
    case "blue":
      return 0;
    case "yellow":
      return 1;
    case "orange":
      return 2;
    case "red":
      return 3;
    default:
      return 0;
  }
}

function getTickZoneClass(tick: number): string {
  if (tick <= 6) return styles.xpTickBlue;
  if (tick <= 18) return styles.xpTickYellow;
  if (tick <= 42) return styles.xpTickOrange;
  return styles.xpTickRed;
}

interface EquipmentCardProps {
  readonly item: EquippedItemView | null;
  readonly emptyLabel: string;
  readonly compact?: boolean;
  readonly onClick?: () => void;
}

function EquipmentCard({ item, emptyLabel, compact = false, onClick }: EquipmentCardProps) {
  if (!item) {
    return (
      <div className={compact ? `${styles.emptyBay} ${styles.emptyBayCompact}` : styles.emptyBay}>
        <span className={styles.emptyBayLabel}>{emptyLabel}</span>
      </div>
    );
  }

  const stats = getEquipmentCardStats(item);

  return (
    <button
      type="button"
      className={compact ? `${styles.equipCard} ${styles.equipCardCompact}` : styles.equipCard}
      onClick={onClick}
      title={formatItemSummaryText(item, DEFAULT_ITEM_DEFINITIONS)}
    >
      {/* Textura de pergaminho rachado + iluminação direcional da mesa */}
      <span className={styles.cardLightingOverlay} aria-hidden="true" />
      <span className={styles.cardGrainOverlay} aria-hidden="true" />

      <div className={styles.equipHeader}>
        <span className={styles.equipGemBlue} aria-hidden="true" />
        <span className={styles.equipName}>{item.name}</span>
        <span className={styles.equipGemRed} aria-hidden="true" />
      </div>

      <div className={styles.equipArt}>
        <div className={styles.equipArtFrame}>
          <EquipmentCardArt item={item} />
        </div>
        {stats.noisy ? (
          <span className={styles.noisyBadge} title="Arma barulhenta">
            <Volume2 size={10} aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {stats.armorText !== null && stats.armorText !== "" ? (
        <div className={styles.equipBanner}>{stats.armorText}</div>
      ) : (
        <div className={styles.equipStatsRow} aria-label="Atributos da carta">
          <div className={styles.equipStatCell} title="Alcance">
            <Footprints size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.range}</span>
          </div>
          <div className={styles.equipStatCell} title="Dados">
            <Dices size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.dice}</span>
          </div>
          <div className={styles.equipStatCell} title="Precisão">
            <Crosshair size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.accuracy}</span>
          </div>
          <div className={styles.equipStatCell} title="Dano">
            <Skull size={9} className={styles.statMicroIcon} aria-hidden="true" />
            <span className={styles.equipStatVal}>{stats.damage}</span>
          </div>
        </div>
      )}
    </button>
  );
}

export function CharacterSheetPanel({
  sheets,
  selectedCharacterId,
  onSelectCharacter,
  isOpen = true,
  onToggleOpen,
  onSelectItem,
  hideSwitcher = false,
  className,
  referenceNote,
}: CharacterSheetPanelProps) {
  const activeSheet = selectSurvivorSheet(sheets, selectedCharacterId);
  const formatted = activeSheet ? formatCharacterSheet(activeSheet) : null;
  const activeIndex = Math.max(
    0,
    sheets.findIndex((s) => s.characterId === formatted?.characterId),
  );
  const cardAsset = formatted ? getSurvivorCardAsset(formatted.characterId, activeIndex) : null;

  const pegStyle:
    | (React.CSSProperties & { "--peg-color"?: string; "--peg-glow"?: string })
    | undefined = cardAsset
    ? {
        "--peg-color": cardAsset.pegColor,
        "--peg-glow": cardAsset.pegGlow,
      }
    : undefined;

  if (!isOpen) {
    return (
      <button
        type="button"
        className={
          className !== undefined && className !== ""
            ? `${styles.collapsedRail} ${className}`
            : styles.collapsedRail
        }
        onClick={() => onToggleOpen?.(true)}
        aria-expanded={false}
        aria-label="Abrir dashboard do sobrevivente"
      >
        <ChevronLeft size={16} aria-hidden="true" />
        {cardAsset ? (
          <img
            src={cardAsset.portraitUrl}
            alt=""
            className={styles.tabAvatar}
            style={{ borderColor: cardAsset.pegColor }}
          />
        ) : null}
        <span>{formatted?.name ?? "Ficha"}</span>
      </button>
    );
  }

  const woundsTaken = formatted
    ? Math.max(0, Math.min(3, formatted.maxHealth - formatted.health))
    : 0;
  const maxActionPegs = Math.max(3, formatted?.actionsRemaining ?? 3);
  const rank = formatted ? dangerRank(formatted.danger.level) : 0;
  const clampedXp = formatted ? Math.max(0, Math.min(43, formatted.xp)) : 0;
  const xpPercent = (clampedXp / 43) * 100;

  const leftHandItem = formatted?.handSlots[0]?.item ?? null;
  const rightHandItem = formatted?.handSlots[1]?.item ?? null;
  const backpackItems = formatted?.backpackSlots ?? [];

  return (
    <aside
      className={
        className !== undefined && className !== ""
          ? `${styles.rightDock} ${className}`
          : styles.rightDock
      }
      aria-label="Dashboard do sobrevivente"
      style={pegStyle}
    >
      {/* Filtro SVG global para textura física de pergaminho/plástico granulado */}
      <svg className={styles.svgDefs} aria-hidden="true">
        <defs>
          <filter id="bp-parchment-grain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.72"
              numOctaves="3"
              seed="14"
              result="noise"
            />
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.10  0 0 0 0.22 0"
              in="noise"
              result="warmNoise"
            />
            <feBlend in="SourceGraphic" in2="warmNoise" mode="multiply" />
          </filter>
        </defs>
      </svg>

      {/* Cabeçalho compacto de troca rápida de sobrevivente (oculto quando o trilho esquerdo está ativo) */}
      {!hideSwitcher ? (
        <div className={styles.switcherBar}>
          <div className={styles.switcherTabs} role="tablist" aria-label="Alternar sobrevivente">
            {sheets.map((sheet, idx) => {
              const asset = getSurvivorCardAsset(sheet.characterId, idx);
              const isSelected = sheet.characterId === formatted?.characterId;
              return (
                <button
                  key={sheet.characterId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={
                    isSelected
                      ? `${styles.switcherTab} ${styles.switcherTabActive}`
                      : styles.switcherTab
                  }
                  onClick={() => {
                    onSelectCharacter(sheet.characterId);
                  }}
                >
                  {asset ? (
                    <img
                      src={asset.portraitUrl}
                      alt=""
                      className={styles.tabAvatar}
                      style={{ borderColor: asset.pegColor }}
                    />
                  ) : null}
                  <span>{sheet.name}</span>
                  {sheet.isActiveTurn ? (
                    <span className={styles.turnDot} title="Turno ativo" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {onToggleOpen ? (
            <button
              type="button"
              className={styles.toggleBtn}
              onClick={() => {
                onToggleOpen(false);
              }}
              aria-label="Recolher dashboard"
              title="Recolher dashboard"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      {!formatted ? (
        <div className={styles.boardTray}>
          <div className={styles.emptyState}>Nenhum sobrevivente disponível para consulta.</div>
        </div>
      ) : (
        <div
          className={styles.boardTray}
          role="tabpanel"
          aria-label={`Dashboard de ${formatted.name}`}
        >
          {/* Faixa superior de pinos físicos: Ferimentos (0–3) + Ações + Zona */}
          <div className={styles.topPegStrip}>
            <div
              className={styles.woundsBlock}
              aria-label={`Ferimentos: ${woundsTaken} de ${formatted.maxHealth}`}
            >
              <span className={styles.skullMedallion} title={`Vida: ${formatted.healthText}`}>
                <Skull size={12} aria-hidden="true" />
              </span>
              <div className={styles.woundHoles}>
                {WOUND_HOLES.map((hole) => {
                  const hasPeg = hole === woundsTaken;
                  return (
                    <div key={hole} className={styles.woundSlot}>
                      <span
                        className={
                          hasPeg ? `${styles.pegHole} ${styles.pegPyramid}` : styles.pegHole
                        }
                        title={
                          hole === 0
                            ? "0 ferimentos (Ileso)"
                            : hole === 3
                              ? "3 ferimentos (Derrotado)"
                              : `${hole} ferimento(s)`
                        }
                      />
                      <span className={styles.woundNum}>{hole}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className={styles.actionsBlock}
              aria-label={`Ações restantes: ${formatted.actionsRemaining}`}
            >
              <span className={styles.stripLabel}>PA</span>
              <div className={styles.actionPegs}>
                {Array.from({ length: maxActionPegs }, (_, idx) => {
                  const active = idx < formatted.actionsRemaining;
                  return (
                    <span
                      key={idx}
                      className={active ? `${styles.pegHole} ${styles.pegPyramid}` : styles.pegHole}
                    />
                  );
                })}
              </div>
            </div>

            <div className={styles.zonePlate}>
              <span className={styles.zoneTag}>{formatted.zoneId}</span>
              <span className={styles.turnTag}>{formatted.isActiveTurn ? "Ativo" : "Espera"}</span>
            </div>
          </div>

          {/* ID Card Oficial em destaque total + Trilhos laterais de pinos + Slot de Corpo 3D */}
          {referenceNote !== undefined && referenceNote !== null ? (
            <div className={styles.emptyState}>{referenceNote}</div>
          ) : null}
          <div className={styles.idCardCenter}>
            <div
              className={styles.skillPegRailLeft}
              aria-label="Pinos de habilidade (Azul, Amarelo, Laranja)"
            >
              <span
                className={
                  rank >= 0 ? `${styles.skillHole} ${styles.pegPyramid}` : styles.skillHole
                }
                title="Nível Azul"
              />
              <span
                className={
                  rank >= 1 ? `${styles.skillHole} ${styles.pegPyramid}` : styles.skillHole
                }
                title="Nível Amarelo (7+ XP)"
              />
              <span
                className={
                  rank >= 2 ? `${styles.skillHole} ${styles.pegPyramid}` : styles.skillHole
                }
                title="Nível Laranja (19+ XP)"
              />
              <span className={styles.skillHole} title="Opção 2 Laranja" />
            </div>

            <div className={styles.idCardFrame}>
              {cardAsset ? (
                <img
                  src={cardAsset.idCardUrl}
                  alt={`ID Card oficial de ${formatted.name}`}
                  className={styles.idCardImg}
                  draggable={false}
                />
              ) : (
                <div className={styles.idCardFallback}>{formatted.name}</div>
              )}

              {/* Vinheta sutil de encaixe físico dentro do molde plástico */}
              <span className={styles.idCardRecessShadow} aria-hidden="true" />

              {/* Carta de Armadura encaixada com sombra física e textura sobre o slot de Corpo */}
              {formatted.armor ? (
                <div className={styles.bodyArmorOverlay}>
                  <EquipmentCard
                    item={formatted.armor}
                    emptyLabel="Corpo"
                    compact
                    onClick={() => onSelectItem?.(formatted.characterId, formatted.armor!)}
                  />
                </div>
              ) : null}
            </div>

            <div className={styles.skillPegRailRight} aria-label="Pinos de habilidade (Vermelho)">
              <span
                className={
                  rank >= 3 ? `${styles.skillHole} ${styles.pegPyramid}` : styles.skillHole
                }
                title="Nível Vermelho (43+ XP)"
              />
              <span className={styles.skillHole} title="Opção 2 Vermelho" />
              <span className={styles.skillHole} title="Opção 3 Vermelho" />
            </div>
          </div>

          {/* Inventário físico abaixo do ID Card: Mão Esquerda + Mão Direita + Mochila */}
          <div className={styles.inventoryGrid}>
            <div className={styles.handCol}>
              <span className={styles.bayCaption}>Mão Esquerda</span>
              <EquipmentCard
                item={leftHandItem}
                emptyLabel="Mão Esq."
                onClick={
                  leftHandItem
                    ? () => onSelectItem?.(formatted.characterId, leftHandItem)
                    : undefined
                }
              />
            </div>

            <div className={styles.handCol}>
              <span className={styles.bayCaption}>Mão Direita</span>
              <EquipmentCard
                item={rightHandItem}
                emptyLabel="Mão Dir."
                onClick={
                  rightHandItem
                    ? () => onSelectItem?.(formatted.characterId, rightHandItem)
                    : undefined
                }
              />
            </div>

            <div className={styles.backpackCol} aria-label="Mochila">
              <span className={styles.bayCaption}>Mochila ({formatted.backpackSummary})</span>
              <div className={styles.backpackFan}>
                {backpackItems.map((slot) =>
                  slot.item ? (
                    <button
                      key={slot.item.instanceId}
                      type="button"
                      className={styles.backpackCardTab}
                      onClick={() => onSelectItem?.(formatted.characterId, slot.item!)}
                      title={formatItemSummaryText(slot.item, DEFAULT_ITEM_DEFINITIONS)}
                    >
                      <span className={styles.backpackCardTitle}>{slot.item.name}</span>
                    </button>
                  ) : (
                    <div
                      key={`bag-slot-${slot.slotIndex}`}
                      className={styles.backpackSlotEmpty}
                      title={slot.emptyLabel}
                    >
                      <span>Ranhura {slot.slotIndex + 1}</span>
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>

          {/* Base do Dashboard: Régua oficial de Experiência 0–43 com chamas e seta deslizante */}
          <div
            className={styles.xpTrackSection}
            aria-label={`Experiência: ${formatted.xp} XP (${formatted.danger.label})`}
          >
            <div className={styles.xpHeaderRow}>
              <span className={styles.bayCaption}>Trilha de Perigo</span>
              <span className={styles.xpBadge}>
                {formatted.xp} XP · {formatted.danger.label}
              </span>
            </div>
            <div className={styles.xpGroove}>
              <div
                className={styles.xpSliderArrow}
                style={{ left: `${xpPercent}%` }}
                title={`${formatted.xp} XP · Nível ${formatted.danger.label}`}
              />
            </div>
            <div className={styles.xpRuler}>
              {XP_TICKS.map((tick) => (
                <span
                  key={tick}
                  className={`${styles.xpTick} ${getTickZoneClass(tick)} ${
                    tick === clampedXp ? styles.xpTickCurrent : ""
                  }`}
                >
                  {tick === 0 ||
                  tick === 6 ||
                  tick === 7 ||
                  tick === 18 ||
                  tick === 19 ||
                  tick === 42 ||
                  tick === 43 ||
                  tick === clampedXp
                    ? tick
                    : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
