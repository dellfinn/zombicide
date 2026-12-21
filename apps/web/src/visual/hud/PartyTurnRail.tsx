import { useState } from "react";
import {
  Crosshair,
  Crown,
  Flame,
  Footprints,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
} from "../icons";
import {
  ActionPips,
  DANGER_META,
  HealthPips,
  resolveDangerLevelFromXp,
  type DangerLevel,
} from "../ui";
import portraitFrameUrl from "../ui/assets/party/portrait-frame.webp";
import tooltipCornerUrl from "../ui/assets/party/tooltip-corner.svg";
import { getSurvivorCardAsset } from "./survivorCardAssets";
import styles from "./PartyTurnRail.module.css";
import type { PartyTurnRailProps } from "./types";

const SKILL_TIER_KEYS: readonly DangerLevel[] = ["blue", "yellow", "orange", "red"];

function renderSkillIcon(
  skill: { readonly id: string; readonly name: string; readonly description: string },
  index: number,
) {
  const text = `${skill.id} ${skill.name} ${skill.description}`.toLowerCase();
  if (/(espada|melee|corpo|combate|machado|golpe|lâmina|lamina|fúria|furia|ataque)/.test(text)) {
    return <Swords size={13} />;
  }
  if (/(arco|distância|distancia|tiro|mira|olhar|sniper|precisão|precisao|ranged)/.test(text)) {
    return <Crosshair size={13} />;
  }
  if (/(escudo|armadura|defesa|bloqu|resist|guarda|vigor)/.test(text)) {
    return <Shield size={13} />;
  }
  if (/(mov|passo|esquiva|escorreg|corrida|ágil|agil|veloz)/.test(text)) {
    return <Footprints size={13} />;
  }
  if (/(fogo|magia|arcano|feitiç|feitic|chama|tocha|luz|farol)/.test(text)) {
    return <Flame size={13} />;
  }
  if (/(ação|acao|action|líder|lider|comando|tática|tatica)/.test(text)) {
    return <Crown size={13} />;
  }
  if (/(alvo|crítico|critico|letal|caçador|cacador)/.test(text)) {
    return <Target size={13} />;
  }

  const fallbacks = [Swords, Sparkles, Crown, Flame] as const;
  const FallbackIcon = fallbacks[index % fallbacks.length] ?? Sparkles;
  return <FallbackIcon size={13} />;
}

const DANGER_DIAMOND_CLASS: Readonly<Record<DangerLevel, string>> = {
  blue: styles.xpBlue,
  yellow: styles.xpYellow,
  orange: styles.xpOrange,
  red: styles.xpRed,
};

const SKILL_CHIP_TIER_CLASS: Readonly<Record<DangerLevel, string>> = {
  blue: styles.skillBlue,
  yellow: styles.skillYellow,
  orange: styles.skillOrange,
  red: styles.skillRed,
};

const TOOLTIP_ORB_TIER_CLASS: Readonly<Record<DangerLevel, string>> = {
  blue: styles.orbBlue,
  yellow: styles.orbYellow,
  orange: styles.orbOrange,
  red: styles.orbRed,
};

const PORTRAIT_CROP_FOCUS: Readonly<
  Record<string, { readonly origin: string; readonly scale: number }>
> = {
  clovis: { origin: "40% 14%", scale: 2.15 },
  nelly: { origin: "30% 18%", scale: 2.25 },
  baldric: { origin: "44% 15%", scale: 2.15 },
  silas: { origin: "36% 12%", scale: 2.25 },
  ann: { origin: "39% 12%", scale: 2.35 },
  samson: { origin: "53% 30%", scale: 2.05 },
};

export function PartyTurnRail({
  sheets,
  selectedCharacterId,
  completedTurnPlayerIds,
  escapedCharacterIds,
  firstPlayerCharacterId = null,
  invisibleSurvivorIds,
  speedBonusMovesByChar,
  pendingSkillChoiceCharacterIds,
  onSelectCharacter,
  onSwitchActiveSurvivor,
  className,
}: PartyTurnRailProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (sheets.length === 0) return null;

  return (
    <nav
      className={
        className !== undefined && className !== "" ? `${styles.rail} ${className}` : styles.rail
      }
      aria-label="Ordem de turno da companhia"
    >
      {sheets.map((sheet, idx) => {
        const asset = getSurvivorCardAsset(sheet.characterId, idx);
        const isSelected = sheet.characterId === selectedCharacterId;
        const isDefeated = sheet.health <= 0;
        const isEscaped = !isDefeated && Boolean(escapedCharacterIds?.includes(sheet.characterId));
        const hasActed =
          !isDefeated &&
          !isEscaped &&
          !sheet.isActiveTurn &&
          (sheet.actionsRemaining <= 0 ||
            Boolean(completedTurnPlayerIds?.includes(sheet.controllerId)));
        const dangerLevel = resolveDangerLevelFromXp(sheet.xp);
        const dangerMeta = DANGER_META[dangerLevel];
        const maxActions = Math.max(3, sheet.actionsRemaining, sheet.xp >= 7 ? 4 : 3);
        const isHovered = hoveredId === sheet.characterId;

        const isFirstPlayer = firstPlayerCharacterId === sheet.characterId;
        const isInvisible = Boolean(invisibleSurvivorIds?.includes(sheet.characterId));
        const speedBonusMoves = speedBonusMovesByChar?.[sheet.characterId] ?? 0;
        const hasPendingSkill = Boolean(
          pendingSkillChoiceCharacterIds?.includes(sheet.characterId),
        );
        const canSwitchToSurvivor =
          !isDefeated &&
          !isEscaped &&
          !sheet.isActiveTurn &&
          !hasActed &&
          onSwitchActiveSurvivor !== undefined;

        const statusNotes: string[] = [];
        if (isFirstPlayer) statusNotes.push("1º Jogador");
        if (isInvisible) statusNotes.push("Invisível");
        if (speedBonusMoves > 0) statusNotes.push(`+${speedBonusMoves} Mov. (Velocidade)`);
        if (hasPendingSkill) statusNotes.push("Habilidade pendente");
        const statusSuffix = statusNotes.length > 0 ? ` · ${statusNotes.join(" · ")}` : "";

        const stateLabel = isDefeated
          ? "Derrotado"
          : isEscaped
            ? "Escapou ✓"
            : sheet.isActiveTurn
              ? `VEZ ATIVA · ${sheet.actionsRemaining} PA${statusSuffix}`
              : hasActed
                ? `Ativação concluída ✓${statusSuffix}`
                : `Aguardando · ${sheet.actionsRemaining} PA${canSwitchToSurvivor ? " (clique para ativar)" : ""}${statusSuffix}`;

        const rowClass = [
          styles.memberRow,
          sheet.isActiveTurn && !isEscaped ? styles.activeTurn : "",
          isSelected ? styles.selected : "",
          hasActed || isEscaped ? styles.acted : "",
          isDefeated ? styles.defeated : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <div
            key={sheet.characterId}
            className={styles.memberAnchor}
            onMouseEnter={() => {
              setHoveredId(sheet.characterId);
            }}
            onMouseLeave={() => {
              setHoveredId((prev) => (prev === sheet.characterId ? null : prev));
            }}
          >
            <button
              type="button"
              className={rowClass}
              onClick={() => {
                if (canSwitchToSurvivor) {
                  onSwitchActiveSurvivor(sheet.characterId);
                } else {
                  onSelectCharacter(sheet.characterId);
                }
              }}
              onFocus={() => {
                setHoveredId(sheet.characterId);
              }}
              onBlur={() => {
                setHoveredId((prev) => (prev === sheet.characterId ? null : prev));
              }}
              aria-pressed={isSelected}
              aria-label={`${sheet.name} — ${stateLabel}`}
              title={`${sheet.name} (${stateLabel})`}
            >
              <span className={styles.portraitShell}>
                <span className={styles.portraitWindow}>
                  {asset ? (
                    <img
                      src={asset.portraitUrl}
                      alt={sheet.name}
                      className={styles.portraitImg}
                      style={{
                        objectPosition: PORTRAIT_CROP_FOCUS[asset.id]?.origin ?? "center 15%",
                        transformOrigin: PORTRAIT_CROP_FOCUS[asset.id]?.origin ?? "center 15%",
                        transform: `scale(${PORTRAIT_CROP_FOCUS[asset.id]?.scale ?? 2.1})`,
                      }}
                      draggable={false}
                    />
                  ) : (
                    <span className={styles.portraitInitial}>
                      {sheet.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </span>

                <img
                  src={portraitFrameUrl}
                  alt=""
                  aria-hidden="true"
                  className={styles.portraitFrameOverlay}
                  draggable={false}
                />

                <span className={styles.orderBadge} aria-hidden="true">
                  <span className={styles.orderBadgeInner}>{idx + 1}</span>
                </span>

                <span
                  className={`${styles.xpDiamond} ${DANGER_DIAMOND_CLASS[dangerLevel]}`}
                  aria-hidden="true"
                >
                  <span className={styles.xpDiamondValue}>
                    {isDefeated ? <Skull size={11} /> : sheet.xp}
                  </span>
                </span>
              </span>

              <span className={styles.memberInfo}>
                <span className={styles.memberName}>
                  {isFirstPlayer ? (
                    <Crown
                      size={11}
                      aria-label="Primeiro Jogador"
                      style={{ color: "#f5c55a", marginRight: 4, verticalAlign: "-1px" }}
                    />
                  ) : null}
                  {sheet.name}
                  {sheet.isActiveTurn && !isDefeated && !isEscaped
                    ? " ★"
                    : isEscaped
                      ? " · Escapou ✓"
                      : hasActed
                        ? " ✓"
                        : ""}
                </span>
                {isInvisible || speedBonusMoves > 0 || hasPendingSkill ? (
                  <span
                    style={{
                      display: "inline-flex",
                      flexWrap: "wrap",
                      gap: 3,
                      marginTop: 1,
                      marginBottom: 1,
                    }}
                  >
                    {isInvisible ? (
                      <span
                        style={{
                          fontSize: 8.5,
                          fontWeight: 800,
                          padding: "1px 4px",
                          borderRadius: 3,
                          background: "rgba(76, 48, 128, 0.85)",
                          border: "1px solid rgba(176, 138, 255, 0.65)",
                          color: "#efe6ff",
                          letterSpacing: "0.04em",
                        }}
                      >
                        INVISÍVEL
                      </span>
                    ) : null}
                    {speedBonusMoves > 0 ? (
                      <span
                        style={{
                          fontSize: 8.5,
                          fontWeight: 800,
                          padding: "1px 4px",
                          borderRadius: 3,
                          background: "rgba(22, 92, 74, 0.85)",
                          border: "1px solid rgba(102, 224, 180, 0.65)",
                          color: "#dffef1",
                          letterSpacing: "0.04em",
                        }}
                      >
                        +{speedBonusMoves} MOV
                      </span>
                    ) : null}
                    {hasPendingSkill ? (
                      <span
                        style={{
                          fontSize: 8.5,
                          fontWeight: 800,
                          padding: "1px 4px",
                          borderRadius: 3,
                          background: "rgba(156, 76, 18, 0.9)",
                          border: "1px solid #f5b342",
                          color: "#fff2d2",
                          letterSpacing: "0.04em",
                        }}
                      >
                        +SKILL
                      </span>
                    ) : null}
                  </span>
                ) : null}

                <span className={styles.pipsRow}>
                  <HealthPips current={sheet.health} max={sheet.maxHealth} />
                </span>

                <span className={styles.pipsRow}>
                  <ActionPips remaining={sheet.actionsRemaining} max={maxActions} />
                </span>

                <span className={styles.skillsStrip} aria-hidden="true">
                  {sheet.unlockedSkills.length > 0 ? (
                    sheet.unlockedSkills.slice(0, 4).map((skill, sIdx) => {
                      const tier = SKILL_TIER_KEYS[Math.min(sIdx, 3)] ?? "blue";
                      return (
                        <span
                          key={skill.id}
                          className={`${styles.skillChip} ${SKILL_CHIP_TIER_CLASS[tier]}`}
                        >
                          {renderSkillIcon(skill, sIdx)}
                        </span>
                      );
                    })
                  ) : (
                    <span className={styles.skillChipMuted}>
                      <Sparkles size={11} />
                    </span>
                  )}
                </span>
              </span>
            </button>

            {isHovered ? (
              <div className={styles.skillsTooltip} role="tooltip">
                <div className={styles.tooltipPanel}>
                  <span className={styles.tooltipArrow} aria-hidden="true" />
                  <img
                    src={tooltipCornerUrl}
                    alt=""
                    aria-hidden="true"
                    className={`${styles.tooltipCorner} ${styles.cornerTL}`}
                  />
                  <img
                    src={tooltipCornerUrl}
                    alt=""
                    aria-hidden="true"
                    className={`${styles.tooltipCorner} ${styles.cornerTR}`}
                  />
                  <img
                    src={tooltipCornerUrl}
                    alt=""
                    aria-hidden="true"
                    className={`${styles.tooltipCorner} ${styles.cornerBR}`}
                  />
                  <img
                    src={tooltipCornerUrl}
                    alt=""
                    aria-hidden="true"
                    className={`${styles.tooltipCorner} ${styles.cornerBL}`}
                  />

                  <div className={styles.tooltipHeader}>
                    <span className={styles.tooltipTitle}>
                      {sheet.name.toUpperCase()} — HABILIDADES
                    </span>
                    <span
                      className={styles.tooltipTierBadge}
                      style={{ color: dangerMeta.colorHex }}
                    >
                      {dangerMeta.label} · {sheet.xp} XP
                    </span>
                  </div>

                  <div className={styles.tooltipDivider} aria-hidden="true">
                    <span className={styles.tooltipDividerLine} />
                    <span className={styles.tooltipDividerGem} />
                    <span className={styles.tooltipDividerLine} />
                  </div>

                  {sheet.unlockedSkills.length > 0 ? (
                    <ul className={styles.tooltipList}>
                      {sheet.unlockedSkills.map((skill, sIdx) => {
                        const tier = SKILL_TIER_KEYS[Math.min(sIdx, 3)] ?? "blue";
                        return (
                          <li key={skill.id} className={styles.tooltipItem}>
                            <span
                              className={`${styles.tooltipOrb} ${TOOLTIP_ORB_TIER_CLASS[tier]}`}
                              aria-hidden="true"
                            />
                            <span className={styles.tooltipSkillText}>
                              <strong className={styles.tooltipSkillName}>{skill.name}</strong>
                              {skill.description ? (
                                <span className={styles.tooltipSkillDesc}>
                                  {" — "}
                                  {skill.description}
                                </span>
                              ) : null}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className={styles.tooltipEmpty}>
                      Nenhuma habilidade adicional desbloqueada ainda. Ganhe XP (7 / 19 / 43) para
                      evoluir.
                    </p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
