import { memo, useCallback, useMemo, useState } from "react";
import type { ZoneId } from "../../../../../packages/engine/navigation";
import {
  areAllZoneWoundsAllocated,
  buildWoundAllocationMap,
  createDefaultZoneAllocations,
  type WoundAllocationCountsByZone,
  type WoundAllocationZonePrompt,
} from "../../gameTable/woundAllocationHelpers";
import { Shield, Skull } from "../icons";
import { OrnateButton, OrnateDialog } from "../ui";
import styles from "./WoundAllocationModal.module.css";

export interface WoundAllocationModalProps {
  readonly zones: readonly WoundAllocationZonePrompt[] | null;
  readonly canCancelToTurn: boolean;
  readonly onConfirm: (allocation: Readonly<Record<ZoneId, readonly string[]>>) => void;
  readonly onCancel: () => void;
}

export const WoundAllocationModal = memo(function WoundAllocationModal({
  zones,
  canCancelToTurn,
  onConfirm,
  onCancel,
}: WoundAllocationModalProps) {
  const zonesKey = useMemo(
    () =>
      zones
        ? zones
            .map(
              (z) =>
                `${z.zoneId}:${z.totalAttacks}:${z.survivors.map((s) => s.characterId).join(",")}`,
            )
            .join("|")
        : "",
    [zones],
  );

  const [stateKey, setStateKey] = useState(zonesKey);
  const [countsByZone, setCountsByZone] = useState<WoundAllocationCountsByZone>(() =>
    zones ? createDefaultZoneAllocations(zones) : {},
  );

  if (stateKey !== zonesKey) {
    setStateKey(zonesKey);
    setCountsByZone(zones ? createDefaultZoneAllocations(zones) : {});
  }

  const handleAdjust = useCallback(
    (zone: WoundAllocationZonePrompt, characterId: string, delta: number) => {
      setCountsByZone((prev) => {
        const currentZone = prev[zone.zoneId] ?? {};
        const currentValue = currentZone[characterId] ?? 0;
        const currentSum = zone.survivors.reduce(
          (sum, s) => sum + (currentZone[s.characterId] ?? 0),
          0,
        );
        const nextValue = currentValue + delta;
        if (nextValue < 0) return prev;
        if (delta > 0 && currentSum >= zone.totalAttacks) return prev;
        return {
          ...prev,
          [zone.zoneId]: {
            ...currentZone,
            [characterId]: nextValue,
          },
        };
      });
    },
    [],
  );

  const handleAssignAll = useCallback((zone: WoundAllocationZonePrompt, characterId: string) => {
    setCountsByZone((prev) => {
      const nextZone: Record<string, number> = {};
      for (const s of zone.survivors) {
        nextZone[s.characterId] = s.characterId === characterId ? zone.totalAttacks : 0;
      }
      return {
        ...prev,
        [zone.zoneId]: nextZone,
      };
    });
  }, []);

  if (!zones || zones.length === 0) return null;

  const isReady = areAllZoneWoundsAllocated(zones, countsByZone);

  const handleConfirmClick = () => {
    if (!isReady) return;
    onConfirm(buildWoundAllocationMap(zones, countsByZone));
  };

  const handleClose = () => {
    if (canCancelToTurn) {
      onCancel();
      return;
    }
    const fallbackCounts = isReady ? countsByZone : createDefaultZoneAllocations(zones);
    onConfirm(buildWoundAllocationMap(zones, fallbackCounts));
  };

  const isExtraActivation = zones.some((z) => z.isExtraActivation === true);

  return (
    <OrnateDialog
      isOpen
      title={
        isExtraActivation
          ? "Distribuir Ferimentos · Ativação Extra"
          : "Distribuir Ferimentos da Horda"
      }
      subtitle={
        isExtraActivation
          ? "Uma Ativação Extra vai atingir zonas com vários sobreviventes. Escolha quem recebe cada ataque antes das rolagens de Armadura."
          : "Escolha como os sobreviventes na mesma zona dividem os ataques dos zumbis antes das rolagens de Armadura."
      }
      icon={<Skull size={18} aria-hidden="true" />}
      variant="crimson"
      onClose={handleClose}
      footer={
        <div className={styles.footerRow}>
          {canCancelToTurn ? (
            <OrnateButton variant="ghost" size="sm" onClick={onCancel}>
              Voltar ao Turno
            </OrnateButton>
          ) : null}
          <OrnateButton
            variant="primary"
            size="sm"
            disabled={!isReady}
            onClick={handleConfirmClick}
          >
            Confirmar Distribuição
          </OrnateButton>
        </div>
      }
    >
      <div className={styles.section}>
        <p className={styles.intro}>
          Pela regra oficial de Black Plague, os jogadores escolhem livremente quem recebe cada
          ataque na zona — inclusive concentrando todos os golpes em um sobrevivente de armadura.
        </p>

        {zones.map((zone) => {
          const zoneCounts = countsByZone[zone.zoneId] ?? {};
          const assigned = zone.survivors.reduce(
            (sum, s) => sum + (zoneCounts[s.characterId] ?? 0),
            0,
          );
          const remaining = zone.totalAttacks - assigned;
          const enemiesText = zone.enemyGroups.map((g) => `${g.count}× ${g.label}`).join(" · ");

          return (
            <div key={zone.zoneId} className={styles.zoneCard}>
              <div className={styles.zoneHeader}>
                <span className={styles.zoneTitle}>Zona {zone.zoneId}</span>
                <div className={styles.zoneMeta}>
                  <span className={styles.enemySummaryBadge}>
                    {zone.totalAttacks} ataque{zone.totalAttacks > 1 ? "s" : ""} ({enemiesText})
                  </span>
                  <span
                    className={`${styles.remainingBadge} ${
                      remaining === 0 ? styles.remainingDone : ""
                    }`}
                  >
                    {remaining === 0
                      ? "Todos alocados"
                      : `${remaining} restante${remaining > 1 ? "s" : ""}`}
                  </span>
                </div>
              </div>

              {(zone.runnerSecondActionAttacks ?? 0) > 0 ? (
                <p className={styles.intro}>
                  Inclui {zone.runnerSecondActionAttacks} ataque
                  {zone.runnerSecondActionAttacks === 1 ? "" : "s"} de Corredor na 2ª ação após
                  entrar na zona.
                </p>
              ) : null}

              {zone.hasAbomination ? (
                <p className={styles.abominationWarn}>
                  Atenção: ferimentos causados por Abominação ignoram rolagens de Armadura e Escudo.
                </p>
              ) : null}

              <div className={styles.survivorList}>
                {zone.survivors.map((survivor) => {
                  const count = zoneCounts[survivor.characterId] ?? 0;
                  return (
                    <div key={survivor.characterId} className={styles.survivorRow}>
                      <div className={styles.survivorInfo}>
                        <span className={styles.survivorName}>{survivor.name}</span>
                        <div className={styles.survivorStats}>
                          <span>
                            PV: {survivor.health}/{survivor.maxHealth}
                          </span>
                          <span className={styles.armorTag}>
                            <Shield size={12} aria-hidden="true" />
                            {survivor.armorSummary}
                          </span>
                        </div>
                      </div>

                      <div className={styles.controls}>
                        <button
                          type="button"
                          className={styles.stepBtn}
                          disabled={count <= 0}
                          aria-label={`Remover ferimento de ${survivor.name}`}
                          onClick={() => {
                            handleAdjust(zone, survivor.characterId, -1);
                          }}
                        >
                          −
                        </button>
                        <span className={styles.countValue}>{count}</span>
                        <button
                          type="button"
                          className={styles.stepBtn}
                          disabled={remaining <= 0}
                          aria-label={`Atribuir ferimento a ${survivor.name}`}
                          onClick={() => {
                            handleAdjust(zone, survivor.characterId, 1);
                          }}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className={styles.allBtn}
                          disabled={count === zone.totalAttacks}
                          onClick={() => {
                            handleAssignAll(zone, survivor.characterId);
                          }}
                        >
                          Tudo aqui
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </OrnateDialog>
  );
});
