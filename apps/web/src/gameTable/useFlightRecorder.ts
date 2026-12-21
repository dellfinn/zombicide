import { useEffect, useRef } from "react";
import {
  buildBoardDebugSnapshot,
  devFlightRecorder,
  formatDiagnosticReport,
  isDevFlightRecorderEnabled,
  recordDevFlightEvent,
  type BoardDebugSnapshot,
  type FlightRecorderEvent,
} from "./flightRecorder";
import type { GameTableState } from "./useGameTableState";
import type { GameTableViewModels } from "./useGameTableViewModels";

export interface ZombicideDebugApi {
  readonly getState: () => BoardDebugSnapshot;
  readonly getRecentEvents: (limit?: number) => readonly FlightRecorderEvent[];
  readonly snapshot: (note?: string) => BoardDebugSnapshot;
  readonly copyReport: (limit?: number) => Promise<string>;
  readonly clear: () => void;
  readonly help: () => void;
}

declare global {
  interface Window {
    __ZOMBICIDE_DEBUG__?: ZombicideDebugApi;
  }
}

interface FlightRecorderContext {
  readonly state: GameTableState;
  readonly viewModels: GameTableViewModels;
}

function buildSnapshotFromContext(ctx: FlightRecorderContext): BoardDebugSnapshot {
  const { state: s, viewModels: vm } = ctx;
  return buildBoardDebugSnapshot({
    match: s.match,
    interactionMode: s.interactionMode,
    activeSkillId: s.activeSkillId,
    selectedZoneId: s.selectedZoneId,
    hoveredZoneId: s.hoveredZoneId,
    activeCharacterId: vm.activeCharacterId,
    activeCharacterName: vm.activeCharacterName,
    activeZoneId: vm.activeZoneId,
    accessibleDestinationIds: vm.boardView.accessibleDestinationIds,
    movementCosts: vm.movementCosts,
  });
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function useFlightRecorder(params: FlightRecorderContext): void {
  const { state, viewModels } = params;
  const latestRef = useRef<FlightRecorderContext>({ state, viewModels });

  useEffect(() => {
    latestRef.current = { state, viewModels };
  }, [state, viewModels]);

  // Registra início de sessão e captura erros globais em dev
  useEffect(() => {
    if (!isDevFlightRecorderEnabled) {
      return () => {
        /* no-op */
      };
    }
    const snap = buildSnapshotFromContext(latestRef.current);
    recordDevFlightEvent("session_start", `Mesa iniciada: ${snap.scenarioName}`, undefined, snap);

    const handleError = (event: ErrorEvent) => {
      recordDevFlightEvent("error", event.message || "Erro de runtime", {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      });
    };
    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error ? event.reason.message : String(event.reason ?? "unknown");
      recordDevFlightEvent("error", `Promise rejeitada: ${reason}`);
    };
    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);
    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  // Registra transições de interactionMode
  const prevModeRef = useRef(state.interactionMode);
  useEffect(() => {
    if (!isDevFlightRecorderEnabled) return;
    if (prevModeRef.current === state.interactionMode) return;
    const from = prevModeRef.current;
    prevModeRef.current = state.interactionMode;
    recordDevFlightEvent("mode_change", `Modo: ${from} -> ${state.interactionMode}`, {
      from,
      to: state.interactionMode,
      activeCharacterId: viewModels.activeCharacterId,
      activeZoneId: viewModels.activeZoneId,
      actionsRemaining: viewModels.activeCharacterActions,
    });
  }, [
    state.interactionMode,
    viewModels.activeCharacterId,
    viewModels.activeZoneId,
    viewModels.activeCharacterActions,
  ]);

  // Expõe window.__ZOMBICIDE_DEBUG__ e atalhos Alt+Shift+D (snapshot) e Alt+Shift+L (limpar)
  useEffect(() => {
    if (!isDevFlightRecorderEnabled) {
      return () => {
        /* no-op */
      };
    }

    const api: ZombicideDebugApi = {
      getState: () => buildSnapshotFromContext(latestRef.current),
      getRecentEvents: (limit = 50) => devFlightRecorder.getRecentEvents(limit),
      snapshot: (note?: string) => {
        const snap = buildSnapshotFromContext(latestRef.current);
        devFlightRecorder.record(
          "snapshot",
          note !== undefined && note.length > 0 ? `Snapshot: ${note}` : "Snapshot manual",
          note !== undefined && note.length > 0 ? { note } : undefined,
          snap,
        );
        return snap;
      },
      copyReport: async (limit = 40) => {
        const snap = buildSnapshotFromContext(latestRef.current);
        const report = formatDiagnosticReport(snap, devFlightRecorder.getRecentEvents(limit));
        if (typeof navigator !== "undefined" && navigator.clipboard !== undefined) {
          try {
            await navigator.clipboard.writeText(report);
          } catch {
            /* fallback: relatório segue retornado e logado */
          }
        }
        return report;
      },
      clear: () => {
        devFlightRecorder.clear();
      },
      help: () => {
        console.info(
          [
            "window.__ZOMBICIDE_DEBUG__ (DEV)",
            "  .getState()             -> snapshot atual do tabuleiro",
            "  .getRecentEvents(n=50)  -> últimos eventos gravados",
            "  .snapshot(nota?)        -> grava snapshot em .debug/session.jsonl",
            "  .copyReport(n=40)       -> copia snapshot + eventos em JSON",
            "  .clear()                -> limpa .debug/session.jsonl",
            "Atalhos: Alt+Shift+D (snapshot + copiar) | Alt+Shift+L (limpar log)",
          ].join("\n"),
        );
      },
    };

    window.__ZOMBICIDE_DEBUG__ = api;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey || isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "d") {
        event.preventDefault();
        const snap = api.snapshot("Atalho Alt+Shift+D");
        void api.copyReport(40);
        latestRef.current.state.appendLog(
          "system",
          "Snapshot de diagnóstico salvo em .debug/session.jsonl e copiado.",
          "Debug",
        );
        console.info("[ZOMBICIDE_DEBUG] Snapshot salvo em .debug/session.jsonl:", snap);
      } else if (key === "l") {
        event.preventDefault();
        api.clear();
        latestRef.current.state.appendLog(
          "system",
          "Log de diagnóstico (.debug/session.jsonl) limpo.",
          "Debug",
        );
        console.info("[ZOMBICIDE_DEBUG] .debug/session.jsonl limpo.");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      delete window.__ZOMBICIDE_DEBUG__;
    };
  }, []);
}
