import {
  debugClearEnemiesInZone,
  debugSetZoneNoise,
  debugSpawnEnemy,
  getEnemyTypeLabelPt,
  type DebugStepSummary,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer";
import type { EnemyTypeId } from "../../../../../packages/engine/spawning";
import type { ZoneId } from "../../../../../packages/engine/navigation";
import { isEnemyTypeId } from "./debugDirectorEquipment";
import type { SurvivorLocationInfo, ZoneOptionInfo } from "./useDebugDirectorDerived";
import styles from "./DebugDirectorDrawer.module.css";

export const FIELDSET_RESET_STYLE = {
  border: 0,
  margin: 0,
  padding: 0,
  minInlineSize: 0,
} as const;

export interface QuickSpawnerProps {
  readonly soloState: SoloMatchState;
  readonly targetZoneId: ZoneId;
  readonly activeSurvivorZoneId: ZoneId | null;
  readonly enemiesInTargetZone: number;
  readonly zoneOptions: readonly ZoneOptionInfo[];
  readonly survivorLocations: readonly SurvivorLocationInfo[];
  readonly spawnEnemyType: EnemyTypeId;
  readonly spawnCount: number;
  readonly showNoiseControls: boolean;
  readonly onSelectZone: (zoneId: ZoneId) => void;
  readonly onChangeEnemyType: (typeId: EnemyTypeId) => void;
  readonly onChangeSpawnCount: (count: number) => void;
  readonly onApply: (summary: DebugStepSummary) => void;
}

const ENEMY_TYPE_CHOICES: readonly EnemyTypeId[] = [
  "walker",
  "runner",
  "fatty",
  "abomination",
  "necromancer",
];

function QuickSpawnerSpawnRow(props: QuickSpawnerProps) {
  const {
    soloState,
    targetZoneId,
    activeSurvivorZoneId,
    spawnEnemyType,
    spawnCount,
    onSelectZone,
    onApply,
  } = props;
  return (
    <div className={styles.row}>
      <button
        type="button"
        className={styles.btnPrimary}
        onClick={() => {
          onApply(
            debugSpawnEnemy(soloState, {
              typeId: spawnEnemyType,
              zoneId: targetZoneId,
              count: spawnCount,
            }),
          );
        }}
      >
        + Spawnar em {targetZoneId}
      </button>
      {activeSurvivorZoneId !== null ? (
        <button
          type="button"
          className={styles.btnStep}
          onClick={() => {
            onSelectZone(activeSurvivorZoneId);
            onApply(
              debugSpawnEnemy(soloState, {
                typeId: spawnEnemyType,
                zoneId: activeSurvivorZoneId,
                count: spawnCount,
              }),
            );
          }}
          title={`Spawnar direto na zona ${activeSurvivorZoneId} do herói ativo para testar ataques`}
        >
          No Herói
        </button>
      ) : null}
    </div>
  );
}

function QuickSpawnerUtilityRow(props: QuickSpawnerProps) {
  const { soloState, targetZoneId, enemiesInTargetZone, showNoiseControls, onApply } = props;
  const noiseLevel = soloState.match.noiseByZone?.[targetZoneId] ?? 0;
  return (
    <div className={styles.row}>
      <button
        type="button"
        className={styles.btnStep}
        disabled={enemiesInTargetZone === 0}
        onClick={() => {
          onApply(debugClearEnemiesInZone(soloState, targetZoneId));
        }}
      >
        Limpar Zumbis ({enemiesInTargetZone})
      </button>
      {showNoiseControls ? (
        <>
          <button
            type="button"
            className={styles.btnStep}
            onClick={() => {
              onApply(debugSetZoneNoise(soloState, targetZoneId, noiseLevel + 1));
            }}
          >
            +1 Ruído
          </button>
          <button
            type="button"
            className={styles.btnStep}
            onClick={() => {
              onApply(debugSetZoneNoise(soloState, targetZoneId, 0));
            }}
          >
            0 Ruído
          </button>
        </>
      ) : null}
    </div>
  );
}

function QuickSpawnerEnemyRow(props: QuickSpawnerProps) {
  return (
    <div className={styles.row}>
      <label className={styles.field}>
        Zumbi
        <select
          className={styles.select}
          value={props.spawnEnemyType}
          onChange={(e) => {
            if (isEnemyTypeId(e.target.value)) props.onChangeEnemyType(e.target.value);
          }}
        >
          {ENEMY_TYPE_CHOICES.map((typeId) => {
            const pool = props.soloState.match.spawning.pools[typeId];
            return (
              <option key={typeId} value={typeId}>
                {getEnemyTypeLabelPt(typeId)} ({pool.available} res.)
              </option>
            );
          })}
        </select>
      </label>
      <label className={styles.field} style={{ maxWidth: 64 }}>
        Qtd
        <input
          type="number"
          min={1}
          max={10}
          className={styles.input}
          value={props.spawnCount}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            props.onChangeSpawnCount(Number.isFinite(parsed) && parsed >= 1 ? parsed : 1);
          }}
        />
      </label>
    </div>
  );
}

function QuickSpawnerSelectors(props: QuickSpawnerProps) {
  return (
    <>
      <label className={styles.field}>
        Bloco / Zona de destino
        <select
          className={styles.select}
          value={props.targetZoneId}
          onChange={(e) => {
            props.onSelectZone(e.target.value);
          }}
          aria-label="Selecionar zona de destino para spawn"
        >
          {props.zoneOptions.map((opt) => (
            <option key={opt.zoneId} value={opt.zoneId}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset
        className={styles.pillRow}
        style={FIELDSET_RESET_STYLE}
        aria-label="Atalhos de zona de sobreviventes"
      >
        {props.survivorLocations
          .filter((s) => s.alive)
          .map((s) => (
            <button
              key={s.characterId}
              type="button"
              className={`${styles.pill} ${props.targetZoneId === s.zoneId ? styles.pillActive : ""}`}
              onClick={() => {
                props.onSelectZone(s.zoneId);
              }}
              title={`Selecionar zona ${s.zoneId} onde está ${s.name}`}
            >
              {s.isActive ? "★ " : ""}
              {s.name} ({s.zoneId})
            </button>
          ))}
      </fieldset>
      <QuickSpawnerEnemyRow {...props} />
    </>
  );
}

export function QuickSpawnerSection(props: QuickSpawnerProps) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>
          {props.showNoiseControls
            ? `Spawn & Ruído · ${props.targetZoneId}`
            : "Spawn Rápido de Zumbi"}
        </h3>
        <span className={styles.miniBadge}>{props.enemiesInTargetZone} na zona</span>
      </div>
      <QuickSpawnerSelectors {...props} />
      <QuickSpawnerSpawnRow {...props} />
      <QuickSpawnerUtilityRow {...props} />
    </div>
  );
}
