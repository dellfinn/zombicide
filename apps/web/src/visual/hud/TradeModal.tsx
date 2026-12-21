import { useMemo, useState } from "react";
import { ArrowDownUp } from "../icons";
import { OrnateButton, OrnateDialog } from "../ui";
import { EquipmentCardArt } from "./EquipmentCardArt";
import { computeTradePreview } from "./tradeHelpers";
import styles from "./TradeModal.module.css";
import type { CharacterSheetViewModel, EquippedItemView } from "./types";

export interface TradeConfirmPayload {
  readonly targetCharacterId: string;
  readonly giveToTarget: readonly string[];
  readonly giveToActor: readonly string[];
}

export interface TradeModalProps {
  readonly isOpen: boolean;
  readonly actorSheet: CharacterSheetViewModel | null;
  readonly allySheets: readonly CharacterSheetViewModel[];
  readonly onConfirm: (payload: TradeConfirmPayload) => void;
  readonly onClose: () => void;
}

interface SlotGroup {
  readonly label: string;
  readonly items: readonly EquippedItemView[];
}

function groupSheetItems(sheet: CharacterSheetViewModel): readonly SlotGroup[] {
  return [
    { label: "Mãos", items: sheet.hands },
    { label: "Armadura", items: sheet.armor ? [sheet.armor] : [] },
    { label: "Mochila", items: sheet.backpack },
  ];
}

export function TradeModal({
  isOpen,
  actorSheet,
  allySheets,
  onConfirm,
  onClose,
}: TradeModalProps) {
  const [selectedAllyId, setSelectedAllyId] = useState<string>(
    () => allySheets[0]?.characterId ?? "",
  );
  const [selectedFromActor, setSelectedFromActor] = useState<readonly string[]>([]);
  const [selectedFromAlly, setSelectedFromAlly] = useState<readonly string[]>([]);
  const [prevOpen, setPrevOpen] = useState(isOpen);

  const effectiveAllyId = allySheets.some((s) => s.characterId === selectedAllyId)
    ? selectedAllyId
    : (allySheets[0]?.characterId ?? "");

  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setSelectedAllyId(effectiveAllyId);
      setSelectedFromActor([]);
      setSelectedFromAlly([]);
    }
  }

  const selectedAlly = useMemo(
    () => allySheets.find((s) => s.characterId === effectiveAllyId) ?? allySheets[0] ?? null,
    [allySheets, effectiveAllyId],
  );

  const preview = useMemo(
    () => computeTradePreview(actorSheet, selectedAlly, selectedFromActor, selectedFromAlly),
    [actorSheet, selectedAlly, selectedFromActor, selectedFromAlly],
  );

  const toggleActorItem = (instanceId: string) => {
    setSelectedFromActor((prev) =>
      prev.includes(instanceId) ? prev.filter((id) => id !== instanceId) : [...prev, instanceId],
    );
  };

  const toggleAllyItem = (instanceId: string) => {
    setSelectedFromAlly((prev) =>
      prev.includes(instanceId) ? prev.filter((id) => id !== instanceId) : [...prev, instanceId],
    );
  };

  const handleSelectAlly = (allyId: string) => {
    setSelectedAllyId(allyId);
    setSelectedFromAlly([]);
  };

  const handleConfirm = () => {
    if (selectedAlly === null || !preview.canConfirm) return;
    onConfirm({
      targetCharacterId: selectedAlly.characterId,
      giveToTarget: selectedFromActor,
      giveToActor: selectedFromAlly,
    });
  };

  if (!isOpen || !actorSheet) return null;

  return (
    <OrnateDialog
      isOpen={isOpen}
      title="Trocar Equipamentos"
      subtitle={`Troca na zona ${actorSheet.zoneId} · Custo: 1 PA (troca bilateral ou unidirecional)`}
      icon={<ArrowDownUp size={18} aria-hidden="true" />}
      variant="bronze"
      onClose={onClose}
      footer={
        <div className={styles.footerRow}>
          <output
            className={preview.canConfirm ? styles.statusReady : styles.statusBlocked}
            aria-live="polite"
          >
            {preview.blockReason ??
              `Entregar ${selectedFromActor.length} · Receber ${selectedFromAlly.length}`}
          </output>
          <div className={styles.footerButtons}>
            <OrnateButton variant="ghost" size="sm" onClick={onClose}>
              Cancelar
            </OrnateButton>
            <OrnateButton
              variant="primary"
              size="sm"
              apCost={1}
              disabled={!preview.canConfirm}
              onClick={handleConfirm}
            >
              Confirmar Troca
            </OrnateButton>
          </div>
        </div>
      }
    >
      {allySheets.length > 1 ? (
        <div
          className={styles.allyPicker}
          role="tablist"
          aria-label="Escolher aliado na mesma zona"
        >
          {allySheets.map((ally) => {
            const active = ally.characterId === selectedAlly?.characterId;
            return (
              <button
                key={ally.characterId}
                type="button"
                role="tab"
                aria-selected={active}
                className={`${styles.allyTab} ${active ? styles.allyTabActive : ""}`}
                onClick={() => {
                  handleSelectAlly(ally.characterId);
                }}
              >
                <span>{ally.name}</span>
                <span className={styles.allyTabCap}>
                  {ally.hands.length + ally.backpack.length}/
                  {ally.handCapacity + ally.backpackCapacity}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {selectedAlly !== null ? (
        <div className={styles.columns}>
          {/* Coluna do sobrevivente ativo */}
          <section className={styles.column} aria-label={`Inventário de ${actorSheet.name}`}>
            <header className={styles.columnHeader}>
              <div>
                <h3 className={styles.columnTitle}>{actorSheet.name}</h3>
                <span className={styles.columnHint}>Clique nos itens para entregar →</span>
              </div>
              <span
                className={`${styles.capacityBadge} ${
                  preview.actorUsedAfter > preview.actorCapacity ? styles.capacityOverflow : ""
                }`}
              >
                {preview.actorUsedBefore} → {preview.actorUsedAfter}/{preview.actorCapacity}
              </span>
            </header>

            {groupSheetItems(actorSheet).map((group) => (
              <div key={group.label} className={styles.slotGroup}>
                <span className={styles.groupLabel}>{group.label}</span>
                {group.items.length === 0 ? (
                  <p className={styles.emptyText}>Vazio</p>
                ) : (
                  <div className={styles.itemGrid}>
                    {group.items.map((item) => {
                      const selected = selectedFromActor.includes(item.instanceId);
                      return (
                        <button
                          key={item.instanceId}
                          type="button"
                          className={`${styles.itemCard} ${selected ? styles.itemCardSend : ""}`}
                          aria-pressed={selected}
                          onClick={() => {
                            toggleActorItem(item.instanceId);
                          }}
                        >
                          <span className={styles.itemArt}>
                            <EquipmentCardArt item={item} />
                          </span>
                          <span className={styles.itemName}>{item.name}</span>
                          {selected ? (
                            <span className={styles.itemBadgeSend}>ENTREGAR →</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </section>

          {/* Coluna do aliado na mesma zona */}
          <section className={styles.column} aria-label={`Inventário de ${selectedAlly.name}`}>
            <header className={styles.columnHeader}>
              <div>
                <h3 className={styles.columnTitle}>{selectedAlly.name}</h3>
                <span className={styles.columnHint}>← Clique nos itens para receber</span>
              </div>
              <span
                className={`${styles.capacityBadge} ${
                  preview.allyUsedAfter > preview.allyCapacity ? styles.capacityOverflow : ""
                }`}
              >
                {preview.allyUsedBefore} → {preview.allyUsedAfter}/{preview.allyCapacity}
              </span>
            </header>

            {groupSheetItems(selectedAlly).map((group) => (
              <div key={group.label} className={styles.slotGroup}>
                <span className={styles.groupLabel}>{group.label}</span>
                {group.items.length === 0 ? (
                  <p className={styles.emptyText}>Vazio</p>
                ) : (
                  <div className={styles.itemGrid}>
                    {group.items.map((item) => {
                      const selected = selectedFromAlly.includes(item.instanceId);
                      return (
                        <button
                          key={item.instanceId}
                          type="button"
                          className={`${styles.itemCard} ${selected ? styles.itemCardReceive : ""}`}
                          aria-pressed={selected}
                          onClick={() => {
                            toggleAllyItem(item.instanceId);
                          }}
                        >
                          <span className={styles.itemArt}>
                            <EquipmentCardArt item={item} />
                          </span>
                          <span className={styles.itemName}>{item.name}</span>
                          {selected ? (
                            <span className={styles.itemBadgeReceive}>← RECEBER</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>
      ) : (
        <p className={styles.emptyText}>Nenhum aliado vivo na mesma zona.</p>
      )}
    </OrnateDialog>
  );
}
