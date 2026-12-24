import { useEffect, useRef } from "react";
import { chooseNextDeterministicCommand } from "../../../../packages/engine/benchmark";
import type { SoloCommand } from "../../../../packages/engine/singleplayer";
import type { GameTableActions } from "./useGameTableActions";
import type { GameTableState } from "./useGameTableState";

export interface BenchmarkDriverStateSnapshot {
  readonly scenarioNumber: number;
  readonly seed: number;
  readonly round: number;
  readonly revision: number;
  readonly status: "in_progress" | "victory" | "defeat";
  readonly activePlayerId: string;
  readonly enemyCount: number;
  readonly aliveSurvivors: number;
  readonly doorsOpened: number;
  readonly searchesPerformed: number;
  readonly enemiesEliminated: number;
  readonly hasDiceRoll: boolean;
  readonly presentationQueueLength: number;
}

export interface BenchmarkStepResult {
  readonly dispatched: boolean;
  readonly commandType: SoloCommand["type"] | "none";
  readonly beforeEnemyCount: number;
  readonly beforeRound: number;
}

export interface ZombicideBenchmarkDriverApi {
  readonly getState: () => BenchmarkDriverStateSnapshot;
  readonly stepNextDeterministic: () => BenchmarkStepResult;
  readonly dispatchCommand: (command: SoloCommand) => void;
  readonly dismissOverlays: () => void;
  readonly previewUiEvent: (kind: "danger_level_up" | "survivor_death") => void;
}

declare global {
  interface Window {
    __ZOMBICIDE_BENCH__?: ZombicideBenchmarkDriverApi;
  }
}

interface UseBenchmarkDriverParams {
  readonly state: GameTableState;
  readonly actions: GameTableActions;
}

function buildSnapshot(state: GameTableState): BenchmarkDriverStateSnapshot {
  const { soloState, diceRoll, presentationQueue } = state;
  const { match, stats } = soloState;
  return {
    scenarioNumber: match.scenarioNumber,
    seed: match.seed,
    round: match.round,
    revision: match.revision,
    status: match.mission.status,
    activePlayerId: match.activePlayerId,
    enemyCount: match.enemies.filter((e) => e.health > 0).length,
    aliveSurvivors: Object.values(match.characters).filter((c) => c.health > 0).length,
    doorsOpened: stats.doorsOpened,
    searchesPerformed: stats.searchesPerformed,
    enemiesEliminated: stats.enemiesEliminated,
    hasDiceRoll: diceRoll !== null,
    presentationQueueLength: presentationQueue.length,
  };
}

export function useBenchmarkDriver({ state, actions }: UseBenchmarkDriverParams): void {
  const latestRef = useRef<UseBenchmarkDriverParams>({ state, actions });

  useEffect(() => {
    latestRef.current = { state, actions };
  }, [state, actions]);

  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === "undefined") {
      return () => {
        /* no-op */
      };
    }

    const api: ZombicideBenchmarkDriverApi = {
      getState: () => buildSnapshot(latestRef.current.state),
      stepNextDeterministic: () => {
        const current = latestRef.current;
        const { soloState } = current.state;
        const beforeEnemyCount = soloState.match.enemies.filter((e) => e.health > 0).length;
        const beforeRound = soloState.match.round;
        if (soloState.match.mission.status !== "in_progress") {
          return {
            dispatched: false,
            commandType: "none",
            beforeEnemyCount,
            beforeRound,
          };
        }
        const cmd = chooseNextDeterministicCommand(soloState);
        current.actions.executeCommand(cmd);
        return {
          dispatched: true,
          commandType: cmd.type,
          beforeEnemyCount,
          beforeRound,
        };
      },
      dispatchCommand: (command) => {
        latestRef.current.actions.executeCommand(command);
      },
      dismissOverlays: () => {
        const current = latestRef.current.state;
        current.setDiceRoll(null);
        current.handleDismissAllPresentation();
      },
      previewUiEvent: (kind) => {
        const current = latestRef.current.state;
        const { soloState } = current;
        current.setDiceRoll(null);
        if (kind === "danger_level_up") {
          const clovisId = soloState.match.participants[0]?.characterId ?? "clovis";
          const clovis = soloState.match.characters[clovisId];
          if (clovis !== undefined) {
            const nextChars = {
              ...soloState.match.characters,
              [clovisId]: {
                ...clovis,
                xp: 19,
                dangerLevel: "orange" as const,
                actionsRemaining: 4,
                pendingSkillChoices: [
                  {
                    tier: "orange" as const,
                    options:
                      soloState.match.characterDefinitions[clovisId]?.skillTree?.orange ?? [],
                  },
                ],
              },
            };
            current.setSoloState({
              ...soloState,
              match: {
                ...soloState.match,
                round: 4,
                characters: nextChars,
              },
            });
          }
          current.setPresentationQueue([
            {
              id: `preview-danger-${Date.now()}`,
              kind: "danger_level_up",
              characterId: clovisId,
              characterName: soloState.match.characterDefinitions[clovisId]?.name ?? "Clovis",
              xp: 19,
              previousLevel: "yellow",
              nextLevel: "orange",
              tableDangerChanged: true,
              previousTableDanger: "yellow",
              nextTableDanger: "orange",
              hasPendingSkillChoice: true,
              unlockedYellowAction: false,
            },
          ]);
          return;
        }
        const nellyId =
          soloState.match.participants.find((p) => p.characterId === "nelly")?.characterId ??
          soloState.match.participants[1]?.characterId ??
          "nelly";
        const firstId = soloState.match.participants[0]?.characterId;
        const nelly = soloState.match.characters[nellyId];
        if (nelly !== undefined) {
          const nextChars = {
            ...soloState.match.characters,
            ...(firstId !== undefined && soloState.match.characters[firstId] !== undefined
              ? {
                  [firstId]: {
                    ...soloState.match.characters[firstId],
                    xp: 11,
                    dangerLevel: "yellow" as const,
                  },
                }
              : {}),
            [nellyId]: {
              ...nelly,
              health: 0,
              xp: 19,
              dangerLevel: "orange" as const,
              actionsRemaining: 0,
            },
          };
          current.setSoloState({
            ...soloState,
            match: {
              ...soloState.match,
              round: 4,
              characters: nextChars,
            },
          });
        }
        current.setPresentationQueue([
          {
            id: `preview-death-${Date.now()}`,
            kind: "survivor_death",
            characterId: nellyId,
            survivorName: soloState.match.characterDefinitions[nellyId]?.name ?? "Nelly",
            zoneId: nelly?.zoneId ?? "B2",
            causeLabel: "Ataque Zumbi",
            remainingSurvivors: Math.max(
              0,
              Object.values(soloState.match.characters).filter((c) => c.health > 0).length - 1,
            ),
            previousTableDanger: "orange",
            nextTableDanger: "yellow",
          },
        ]);
      },
    };

    window.__ZOMBICIDE_BENCH__ = api;
    return () => {
      delete window.__ZOMBICIDE_BENCH__;
    };
  }, []);
}
