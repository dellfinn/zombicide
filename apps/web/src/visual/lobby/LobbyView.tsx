import { useMemo } from "react";
import { CheckCircle2, Play } from "../icons";
import { ScreenBackdrop, screenKitStyles } from "../ui/screenKit";
import { LobbyChatPanel } from "./components/LobbyChatPanel";
import { LobbyEntryCard } from "./components/LobbyEntryCard";
import { LobbyScenarioSelector } from "./components/LobbyScenarioSelector";
import { LobbyCharacterGrid, LobbySeatList } from "./components/LobbySeatGrid";
import { LobbyShareBar } from "./components/LobbyShareBar";
import { detectInitialRoomCode, resolveDefaultShareBaseUrl } from "./helpers/lobbyUrl";
import styles from "./LobbyView.module.css";
import {
  DEFAULT_CHARACTERS,
  DEFAULT_SCENARIOS,
  evaluateStartMatchEligibility,
  resolveCharacterOptions,
} from "./lobbyRules";
import { ReconnectBanner } from "./ReconnectBanner";
import { buildShareableRoomUrl } from "./roomCode";
import { useRenderCounter } from "../../perf/renderProfiler";
import type { LobbyViewProps } from "./types";

export type { LobbyViewProps } from "./types";

export function LobbyView({
  snapshot,
  onJoin,
  onSelectCharacter,
  onSelectScenario,
  onSetReady,
  onStartMatch,
  onLeave,
  onRequestSync,
  onDismissRejection,
  onPlayOffline,
  initialRoomCode,
  initialPlayerName = "",
  shareBaseUrl,
  characters = DEFAULT_CHARACTERS,
  scenarios = DEFAULT_SCENARIOS,
  minPlayers = 1,
  className,
}: LobbyViewProps) {
  useRenderCounter("LobbyView");
  const detectedCode = useMemo(() => detectInitialRoomCode(initialRoomCode), [initialRoomCode]);
  const lobby = snapshot.lobby;

  const currentSeat = useMemo(() => {
    if (!lobby || snapshot.playerId === null || snapshot.playerId === "") {
      return null;
    }
    return lobby.seats.find((seat) => seat.playerId === snapshot.playerId) ?? null;
  }, [lobby, snapshot.playerId]);

  const isHost = Boolean(
    lobby &&
    snapshot.playerId !== null &&
    snapshot.playerId !== "" &&
    lobby.hostPlayerId === snapshot.playerId,
  );

  const characterOptions = useMemo(
    () => resolveCharacterOptions(lobby?.availableCharacters ?? [], characters),
    [lobby?.availableCharacters, characters],
  );

  const startEligibility = useMemo(
    () =>
      evaluateStartMatchEligibility(lobby, snapshot.playerId, {
        minPlayers,
        starting: snapshot.startRequested,
      }),
    [lobby, snapshot.playerId, minPlayers, snapshot.startRequested],
  );

  const shareableUrl = useMemo(() => {
    const code = lobby?.roomCode ?? snapshot.roomCode;
    if (code === null || code === "") {
      return null;
    }
    try {
      return buildShareableRoomUrl(resolveDefaultShareBaseUrl(shareBaseUrl), code);
    } catch {
      return null;
    }
  }, [lobby?.roomCode, snapshot.roomCode, shareBaseUrl]);

  if (!lobby) {
    return (
      <ScreenBackdrop hideHeader className={className}>
        <ReconnectBanner
          status={snapshot.status}
          roomCode={snapshot.roomCode}
          reconnectAttempt={snapshot.reconnectAttempt}
          isSyncing={snapshot.isSyncing}
          lastRejected={snapshot.lastRejected}
          onRequestSync={onRequestSync}
          onDismissRejection={onDismissRejection}
        />

        <LobbyEntryCard
          snapshot={snapshot}
          detectedCode={detectedCode}
          initialPlayerName={initialPlayerName}
          onJoin={onJoin}
          onPlayOffline={onPlayOffline}
        />
      </ScreenBackdrop>
    );
  }

  const chatAuthor =
    (currentSeat?.playerName !== undefined && currentSeat.playerName !== ""
      ? currentSeat.playerName
      : null) ??
    (snapshot.playerName !== null && snapshot.playerName !== "" ? snapshot.playerName : null) ??
    "Você";

  return (
    <ScreenBackdrop
      title="Preparação da Companhia"
      eyebrow="Vigília de Cinzas"
      className={className}
      headerRight={
        <LobbyShareBar
          roomCode={lobby.roomCode}
          status={snapshot.status}
          isSyncing={snapshot.isSyncing}
          shareableUrl={shareableUrl}
          onRequestSync={onRequestSync}
          onLeave={onLeave}
        />
      }
    >
      <ReconnectBanner
        status={snapshot.status}
        roomCode={lobby.roomCode}
        reconnectAttempt={snapshot.reconnectAttempt}
        isSyncing={snapshot.isSyncing}
        lastRejected={snapshot.lastRejected}
        onRequestSync={onRequestSync}
        onDismissRejection={onDismissRejection}
      />

      <div className={styles.lobbyGrid}>
        <div className={styles.leftColumn}>
          <LobbySeatList
            seats={lobby.seats}
            hostPlayerId={lobby.hostPlayerId}
            currentPlayerId={snapshot.playerId}
            characterOptions={characterOptions}
          />
          <LobbyChatPanel defaultAuthor={chatAuthor} />
        </div>

        <div className={styles.rightColumn}>
          <LobbyCharacterGrid
            seats={lobby.seats}
            currentPlayerId={snapshot.playerId}
            currentCharacterId={currentSeat?.characterId ?? null}
            characterOptions={characterOptions}
            started={lobby.started}
            onSelectCharacter={onSelectCharacter}
          />
          <LobbyScenarioSelector
            scenarios={scenarios}
            selectedScenarioId={lobby.scenarioId}
            isHost={isHost}
            started={lobby.started}
            onSelectScenario={onSelectScenario}
          />
        </div>
      </div>

      <footer className={screenKitStyles.footerBar}>
        <p className={screenKitStyles.footerSummary}>
          {startEligibility.canStart
            ? "Companhia pronta. Você pode iniciar a partida."
            : startEligibility.primaryMessage}
        </p>

        <div className={screenKitStyles.footerActions}>
          {onPlayOffline ? (
            <button type="button" className={screenKitStyles.btnSecondary} onClick={onPlayOffline}>
              Modo offline
            </button>
          ) : null}

          {currentSeat && !lobby.started ? (
            <button
              type="button"
              className={
                currentSeat.ready ? screenKitStyles.btnReady : screenKitStyles.btnSecondary
              }
              disabled={currentSeat.characterId === null || currentSeat.characterId === ""}
              onClick={() => {
                onSetReady(!currentSeat.ready);
              }}
            >
              <CheckCircle2 size={15} aria-hidden="true" />
              {currentSeat.ready ? "Pronto (cancelar)" : "Marcar como pronto"}
            </button>
          ) : null}

          <button
            type="button"
            className={screenKitStyles.btnGold}
            disabled={!startEligibility.canStart}
            onClick={onStartMatch}
          >
            <Play size={15} aria-hidden="true" />
            {snapshot.startRequested
              ? "Iniciando..."
              : lobby.started
                ? "Partida iniciada"
                : "Iniciar Partida"}
          </button>
        </div>
      </footer>
    </ScreenBackdrop>
  );
}
