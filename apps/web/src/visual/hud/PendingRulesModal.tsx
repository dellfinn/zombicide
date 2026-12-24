import { memo } from "react";
import {
  getSkillMetadata,
  type SkillId,
  type SkillTierWithChoice,
} from "../../../../../packages/engine/characters";
import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../packages/engine/scenarios";
import type { SoloMatchState } from "../../../../../packages/engine/singleplayer";
import { Backpack, Skull, Sparkles } from "../icons";
import { OrnateButton, OrnateDialog } from "../ui";
import { EquipmentCardArt } from "./EquipmentCardArt";
import styles from "./PendingRulesModal.module.css";
import type { EquippedItemView } from "./types";

export interface PendingRulesModalProps {
  readonly soloState: SoloMatchState;
  readonly onResolveSearchLoot: (discardCardId: string) => void;
  readonly onChooseNecromancerSpawnRemoval: (tokenId: string) => void;
  readonly onChooseSkill: (
    characterId: string,
    tier: SkillTierWithChoice,
    skillId: SkillId,
  ) => void;
}

function toEquippedView(
  instanceId: string,
  definitionId: string,
  soloState: SoloMatchState,
): EquippedItemView {
  const def =
    soloState.match.equipmentDeck.definitions[definitionId] ??
    DEFAULT_ITEM_DEFINITIONS[definitionId];
  return {
    instanceId,
    definitionId,
    name: def?.name ?? definitionId,
    category: def?.category ?? "utility",
  };
}

function formatSpawnTokenKind(kind: string): string {
  switch (kind) {
    case "necromancer":
      return "Necromante";
    case "blue":
      return "Azul";
    case "green":
      return "Verde";
    default:
      return "Padrão";
  }
}

export const PendingRulesModal = memo(function PendingRulesModal({
  soloState,
  onResolveSearchLoot,
  onChooseNecromancerSpawnRemoval,
  onChooseSkill,
}: PendingRulesModalProps) {
  if (soloState.match.mission.status !== "in_progress") return null;

  // 1. Resolução de busca com inventário cheio (pendingSearchLoot)
  const pendingLoot = soloState.pendingSearchLoot ?? null;
  if (pendingLoot !== null) {
    const survivorName =
      soloState.match.characterDefinitions[pendingLoot.survivorId]?.name ?? pendingLoot.survivorId;
    const inv = soloState.match.inventories[pendingLoot.survivorId];
    const drawnView = toEquippedView(
      pendingLoot.drawnCard.instanceId,
      pendingLoot.drawnCard.definitionId,
      soloState,
    );
    const existingItems: readonly {
      readonly slotLabel: string;
      readonly item: EquippedItemView;
    }[] = [
      ...(inv?.hands ?? []).map((i, idx) => ({
        slotLabel: idx === 0 ? "Mão Esq." : "Mão Dir.",
        item: toEquippedView(i.instanceId, i.definitionId, soloState),
      })),
      ...(inv?.armor
        ? [
            {
              slotLabel: "Armadura",
              item: toEquippedView(inv.armor.instanceId, inv.armor.definitionId, soloState),
            },
          ]
        : []),
      ...(inv?.backpack ?? []).map((i) => ({
        slotLabel: "Mochila",
        item: toEquippedView(i.instanceId, i.definitionId, soloState),
      })),
    ];

    return (
      <OrnateDialog
        isOpen
        title="Inventário Cheio — Resolver Busca"
        subtitle={`${survivorName} encontrou um item com o inventário cheio. Escolha uma carta para descartar.`}
        icon={<Backpack size={18} aria-hidden="true" />}
        variant="bronze"
        onClose={() => {
          onResolveSearchLoot(drawnView.instanceId);
        }}
        footer={
          <OrnateButton
            variant="ghost"
            size="sm"
            onClick={() => {
              onResolveSearchLoot(drawnView.instanceId);
            }}
          >
            Descartar {drawnView.name}
          </OrnateButton>
        }
      >
        <div className={styles.section}>
          <div className={styles.drawnLootBox}>
            <div className={styles.drawnLootInfo}>
              <span className={styles.drawnArt}>
                <EquipmentCardArt item={drawnView} />
              </span>
              <div>
                <div className={styles.drawnName}>{drawnView.name}</div>
                <div className={styles.drawnMeta}>
                  Carta recém-encontrada — clique em um item abaixo para substituí-lo, ou descarte
                  esta carta.
                </div>
              </div>
            </div>
          </div>

          <div className={styles.inventoryGrid}>
            {existingItems.map(({ slotLabel, item }) => (
              <button
                key={item.instanceId}
                type="button"
                className={styles.inventoryCard}
                onClick={() => {
                  onResolveSearchLoot(item.instanceId);
                }}
              >
                <span className={styles.inventorySlotTag}>{slotLabel}</span>
                <span className={styles.drawnArt}>
                  <EquipmentCardArt item={item} />
                </span>
                <span className={styles.inventoryName}>{item.name}</span>
                <span className={styles.inventoryActionHint}>Descartar e ficar com nova</span>
              </button>
            ))}
          </div>
        </div>
      </OrnateDialog>
    );
  }

  // 2. Recompensa de eliminação de Necromante (escolher qual Spawn Token remover)
  if (soloState.pendingNecromancerKillRewards.length > 0) {
    const activeTokens = soloState.spawnTokens.filter((token) => token.active);
    if (activeTokens.length > 0) {
      return (
        <OrnateDialog
          isOpen
          title="Necromante Eliminado!"
          subtitle="Escolha qual ficha de Spawn remover permanentemente do tabuleiro."
          icon={<Skull size={18} aria-hidden="true" />}
          variant="crimson"
          onClose={() => {
            onChooseNecromancerSpawnRemoval(activeTokens[0].id);
          }}
        >
          <div className={styles.section}>
            <p className={styles.intro}>
              Pela regra oficial do Necromante, eliminar um Necromante permite remover uma Zona de
              Spawn ativa (inclusive a própria ficha dele ou outra ficha padrão do tabuleiro).
            </p>
            <div className={styles.optionList}>
              {activeTokens.map((token) => (
                <button
                  key={token.id}
                  type="button"
                  className={styles.optionCard}
                  onClick={() => {
                    onChooseNecromancerSpawnRemoval(token.id);
                  }}
                >
                  <div className={styles.optionHeader}>
                    <span className={styles.optionTitle}>Zona {token.zoneId}</span>
                    <span
                      className={`${styles.optionBadge} ${
                        token.kind === "necromancer" ? styles.optionBadgeCrimson : ""
                      }`}
                    >
                      {formatSpawnTokenKind(token.kind)}
                    </span>
                  </div>
                  <p className={styles.optionDesc}>
                    Remover ficha de Spawn nesta zona ({token.id}).
                  </p>
                </button>
              ))}
            </div>
          </div>
        </OrnateDialog>
      );
    }
  }

  // 3. Escolha de Habilidade (nível Laranja ou Vermelho)
  for (const participant of soloState.match.participants) {
    const char = soloState.match.characters[participant.characterId];
    if (char === undefined || char.health <= 0) continue;
    const pendingChoice = char.pendingSkillChoices?.[0];
    if (!pendingChoice || pendingChoice.options.length === 0) continue;

    const charName =
      soloState.match.characterDefinitions[participant.characterId]?.name ??
      participant.displayName;
    const tierLabel = pendingChoice.tier === "orange" ? "Laranja" : "Vermelho";

    return (
      <OrnateDialog
        isOpen
        title={`Nova Habilidade — ${charName}`}
        subtitle={`${charName} atingiu o Nível ${tierLabel} (${char.xp} XP). Escolha 1 habilidade permanente:`}
        icon={<Sparkles size={18} aria-hidden="true" />}
        variant={pendingChoice.tier === "red" ? "crimson" : "bronze"}
        onClose={() => {
          onChooseSkill(participant.characterId, pendingChoice.tier, pendingChoice.options[0]);
        }}
      >
        <div className={styles.section}>
          <div className={styles.optionList}>
            {pendingChoice.options.map((skillId) => {
              const meta = getSkillMetadata(skillId);
              return (
                <button
                  key={skillId}
                  type="button"
                  className={styles.optionCard}
                  onClick={() => {
                    onChooseSkill(participant.characterId, pendingChoice.tier, skillId);
                  }}
                >
                  <div className={styles.optionHeader}>
                    <span className={styles.optionTitle}>{meta?.namePt ?? skillId}</span>
                    <span
                      className={`${styles.optionBadge} ${
                        pendingChoice.tier === "red" ? styles.optionBadgeCrimson : ""
                      }`}
                    >
                      {tierLabel}
                    </span>
                  </div>
                  <p className={styles.optionDesc}>
                    {meta?.description ?? "Habilidade especial do sobrevivente."}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </OrnateDialog>
    );
  }

  return null;
});
