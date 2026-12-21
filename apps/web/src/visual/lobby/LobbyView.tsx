import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import {
  Castle,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Crown,
  Dices,
  LogOut,
  Map as MapIcon,
  Play,
  RefreshCw,
  Shield,
  Skull,
  User,
  Users,
  Wifi,
  WifiOff,
} from "../icons";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
} from "../../../../../packages/engine/scenarios";
import type { SoloDifficulty } from "../../../../../packages/engine/singleplayer";
import { getSurvivorCardAsset } from "../hud/survivorCardAssets";
import {
  DifficultySelector,
  MissionSelector,
  OrnateTabs,
  ScreenBackdrop,
  SurvivorSelectCard,
  screenKitStyles,
} from "../ui/screenKit";
import {
  DEFAULT_CHARACTERS,
  DEFAULT_SCENARIOS,
  evaluateStartMatchEligibility,
  getCharacterOwnerSeat,
  isCharacterTakenByOther,
  resolveCharacterOptions,
} from "./lobbyRules";
import { ReconnectBanner } from "./ReconnectBanner";
import {
  buildShareableRoomUrl,
  generateRoomCode,
  parseRoomCodeFromSearch,
  validateRoomCode,
} from "./roomCode";
import styles from "./LobbyView.module.css";
import type { LobbyViewProps } from "./types";

type EntryMode = "create" | "join";

interface LocalChatMessage {
  readonly id: string;
  readonly author: string;
  readonly text: string;
}

function detectInitialRoomCode(explicitCode?: string | null): string | null {
  if (explicitCode !== undefined && explicitCode !== null && explicitCode !== "") {
    const validated = validateRoomCode(explicitCode);
    if (validated.valid) {
      return validated.normalized;
    }
  }
  if (typeof window !== "undefined" && window.location?.search) {
    return parseRoomCodeFromSearch(window.location.search);
  }
  return null;
}

function resolveDefaultShareBaseUrl(explicitBaseUrl?: string): string {
  if (explicitBaseUrl !== undefined && explicitBaseUrl !== "") {
    return explicitBaseUrl;
  }
  if (typeof window !== "undefined" && window.location?.href) {
    return window.location.href;
  }
  return "http://localhost:5173/";
}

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
  const detectedCode = useMemo(() => detectInitialRoomCode(initialRoomCode), [initialRoomCode]);

  const [entryMode, setEntryMode] = useState<EntryMode>(detectedCode !== null ? "join" : "create");
  const [playerName, setPlayerName] = useState(
    initialPlayerName !== "" ? initialPlayerName : (snapshot.playerName ?? ""),
  );
  const [createCode, setCreateCode] = useState(() => generateRoomCode(6));
  const [joinCode, setJoinCode] = useState(detectedCode ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lobbyDifficulty, setLobbyDifficulty] = useState<SoloDifficulty>("normal");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<readonly LocalChatMessage[]>([
    {
      id: "sys-welcome",
      author: "Vigília",
      text: "Escolha seu sobrevivente e marque Pronto para iniciar a expedição.",
    },
  ]);

  useEffect(() => {
    if (!copiedLink) {
      return () => {
        // no-op
      };
    }
    const timer = setTimeout(() => {
      setCopiedLink(false);
    }, 2400);
    return () => {
      clearTimeout(timer);
    };
  }, [copiedLink]);

  const activeCodeInput = entryMode === "create" ? createCode : joinCode;
  const codeValidation = useMemo(() => validateRoomCode(activeCodeInput), [activeCodeInput]);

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

  const catalogById = useMemo(() => {
    const map = new Map(DEFAULT_CHARACTER_CATALOG.map((c) => [c.id, c]));
    return map;
  }, []);

  const missionOptions = useMemo(
    () =>
      scenarios.map((s) => ({
        id: s.id,
        number: s.index,
        name: s.name,
        tileCount: s.tileCount,
        description: s.summary,
      })),
    [scenarios],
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

  function handleEntrySubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmedName = playerName.trim();
    if (!trimmedName) {
      setFormError("Informe seu nome para entrar na vigília.");
      return;
    }
    if (!codeValidation.valid) {
      setFormError(codeValidation.error ?? "Código de sala inválido.");
      return;
    }

    setFormError(null);
    onJoin({
      roomCode: codeValidation.normalized,
      playerName: trimmedName,
    });
  }

  async function handleCopyShareLink(): Promise<void> {
    if (shareableUrl === null || shareableUrl === "") {
      return;
    }
    try {
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.clipboard?.writeText === "function"
      ) {
        await navigator.clipboard.writeText(shareableUrl);
        setCopiedLink(true);
      }
    } catch {
      setCopiedLink(false);
    }
  }

  function handleSendChat(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    const author =
      (currentSeat?.playerName !== undefined && currentSeat.playerName !== ""
        ? currentSeat.playerName
        : null) ??
      (snapshot.playerName !== null && snapshot.playerName !== "" ? snapshot.playerName : null) ??
      "Você";
    setChatMessages((prev) => [...prev.slice(-19), { id: `msg-${Date.now()}`, author, text }]);
    setChatInput("");
  }

  // Tela 3 — Entrada Multiplayer (Criar ou Entrar em Sala)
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

        <div className={styles.entryCenter}>
          <h1 className={styles.entryCrestTitle}>Vigília de Cinzas</h1>

          <section className={styles.entryCard} aria-label="Entrada da sala multiplayer">
            <div className={styles.entryHeader}>
              <div />
              <div className={styles.entryTitleBlock}>
                <Castle size={24} color="#f1cc83" aria-hidden="true" />
                <span className={styles.entryEyebrow}>Multiplayer Cooperativo</span>
                <h2 className={styles.entryTitle}>Sala Privada</h2>
              </div>

              <div className={styles.entryHeaderRight}>
                {onPlayOffline ? (
                  <button
                    type="button"
                    className={screenKitStyles.btnSecondary}
                    onClick={onPlayOffline}
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    Voltar à Home
                  </button>
                ) : null}
              </div>
            </div>

            <form className={styles.entryForm} onSubmit={handleEntrySubmit} noValidate>
              <OrnateTabs
                fullWidth
                ariaLabel="Modo de entrada"
                activeId={entryMode}
                onChange={(next) => {
                  setEntryMode(next);
                  setFormError(null);
                }}
                tabs={[
                  {
                    id: "create",
                    label: "Criar sala privada",
                    icon: <Crown size={15} aria-hidden="true" />,
                  },
                  {
                    id: "join",
                    label: "Entrar por código",
                    icon: <Users size={15} aria-hidden="true" />,
                  },
                ]}
              />

              <div className={styles.fieldGrid}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="lobby-player-name">
                    Seu nome na mesa
                  </label>
                  <input
                    id="lobby-player-name"
                    className={styles.input}
                    type="text"
                    value={playerName}
                    maxLength={32}
                    placeholder="Ex.: Kaique"
                    onChange={(event) => {
                      setPlayerName(event.target.value);
                      if (formError !== null) setFormError(null);
                    }}
                  />
                  <p className={styles.fieldHint}>
                    Visível para os demais jogadores na lista de assentos.
                  </p>
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="lobby-room-code">
                    {entryMode === "create" ? "Código da nova sala" : "Código da sala"}
                  </label>
                  <div className={styles.inputRow}>
                    <input
                      id="lobby-room-code"
                      className={`${styles.input} ${styles.codeInput}`}
                      type="text"
                      value={activeCodeInput}
                      maxLength={16}
                      placeholder="EX: CINZAS"
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        if (entryMode === "create") {
                          setCreateCode(nextValue);
                        } else {
                          setJoinCode(nextValue);
                        }
                        if (formError !== null) setFormError(null);
                      }}
                    />
                    {entryMode === "create" ? (
                      <button
                        type="button"
                        className={screenKitStyles.btnSecondary}
                        onClick={() => {
                          setCreateCode(generateRoomCode(6));
                        }}
                        title="Gerar outro código"
                        aria-label="Gerar novo código de sala"
                      >
                        <Dices size={15} aria-hidden="true" />
                        Gerar
                      </button>
                    ) : null}
                  </div>

                  {activeCodeInput.trim().length > 0 && !codeValidation.valid ? (
                    <p className={styles.fieldError}>{codeValidation.error}</p>
                  ) : (
                    <p className={styles.fieldHint}>3 a 16 caracteres alfanuméricos.</p>
                  )}
                </div>
              </div>

              {snapshot.roomCode !== null &&
              snapshot.roomCode !== "" &&
              snapshot.sessionToken !== null &&
              snapshot.sessionToken !== "" ? (
                <div className={styles.recentSessionCard}>
                  <span>
                    Sessão recente disponível · Sala <strong>{snapshot.roomCode}</strong>
                  </span>
                  <button
                    type="button"
                    className={screenKitStyles.btnSecondary}
                    onClick={() => {
                      const trimmed = playerName.trim();
                      onJoin({
                        roomCode: snapshot.roomCode!,
                        playerName:
                          trimmed !== ""
                            ? trimmed
                            : snapshot.playerName !== null && snapshot.playerName !== ""
                              ? snapshot.playerName
                              : "Jogador",
                        sessionToken: snapshot.sessionToken ?? undefined,
                      });
                    }}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    Reconectar
                  </button>
                </div>
              ) : null}

              {formError !== null && formError !== "" ? (
                <p className={styles.fieldError} role="alert">
                  {formError}
                </p>
              ) : null}

              <div className={styles.entryFooter}>
                <p className={styles.fieldHint}>
                  {detectedCode !== null
                    ? `Código ${detectedCode} detectado no link da sala.`
                    : `Convite direto via link ?sala=${codeValidation.valid ? codeValidation.normalized : "CINZAS"}`}
                </p>

                <button
                  type="submit"
                  className={screenKitStyles.btnGold}
                  disabled={snapshot.status === "connecting"}
                >
                  <Play size={15} aria-hidden="true" />
                  {snapshot.status === "connecting"
                    ? "Conectando..."
                    : entryMode === "create"
                      ? "Criar e entrar na sala"
                      : "Entrar na sala"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </ScreenBackdrop>
    );
  }

  // Tela 4 — Sala de Espera Multiplayer (Preparação da Companhia)
  const connectedCount = lobby.seats.filter((seat) => seat.connected).length;
  const readyCount = lobby.seats.filter((seat) => seat.connected && seat.ready).length;

  return (
    <ScreenBackdrop
      title="Preparação da Companhia"
      eyebrow="Vigília de Cinzas"
      className={className}
      headerRight={
        <>
          <div className={styles.roomTopBadges}>
            <span className={styles.roomCodeBadge} aria-label={`Código da sala ${lobby.roomCode}`}>
              Sala: {lobby.roomCode}
            </span>
            <span
              className={`${styles.statusPill} ${
                snapshot.status === "connected" ? styles.statusOnline : styles.statusWarn
              }`}
            >
              {snapshot.status === "connected" ? (
                <Wifi size={12} aria-hidden="true" />
              ) : (
                <WifiOff size={12} aria-hidden="true" />
              )}
              {snapshot.status === "connected"
                ? "Conectado"
                : snapshot.status === "reconnecting"
                  ? "Reconectando"
                  : "Desconectado"}
            </span>
          </div>

          {shareableUrl !== null ? (
            <button
              type="button"
              className={screenKitStyles.btnSecondary}
              onClick={() => {
                void handleCopyShareLink();
              }}
            >
              {copiedLink ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              {copiedLink ? "Link copiado" : "Copiar link"}
            </button>
          ) : null}

          {onRequestSync ? (
            <button
              type="button"
              className={screenKitStyles.btnSecondary}
              onClick={onRequestSync}
              disabled={snapshot.isSyncing}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Sincronizar
            </button>
          ) : null}

          {onLeave ? (
            <button type="button" className={screenKitStyles.btnDanger} onClick={onLeave}>
              <LogOut size={14} aria-hidden="true" />
              Sair
            </button>
          ) : null}
        </>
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
          <section className={screenKitStyles.panel} aria-label="Jogadores conectados">
            <div className={screenKitStyles.panelHeader}>
              <h2 className={screenKitStyles.panelTitle}>
                <Users size={15} color="#f1cc83" aria-hidden="true" />
                Assentos da Sala ({readyCount}/{connectedCount} prontos)
              </h2>
            </div>

            <ul className={styles.seatList}>
              {lobby.seats.map((seat, idx) => {
                const isSeatHost = seat.playerId === lobby.hostPlayerId;
                const isSeatSelf = seat.playerId === snapshot.playerId;
                const chosenCharacter =
                  seat.characterId !== null && seat.characterId !== ""
                    ? characterOptions.find((item) => item.id === seat.characterId)
                    : null;
                const seatAsset =
                  seat.characterId !== null && seat.characterId !== ""
                    ? getSurvivorCardAsset(seat.characterId, idx)
                    : null;

                return (
                  <li
                    key={seat.playerId}
                    className={[
                      styles.seatItem,
                      isSeatSelf ? styles.seatItemSelf : "",
                      !seat.connected ? styles.seatItemDisconnected : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {seatAsset ? (
                      <img
                        src={seatAsset.portraitUrl}
                        alt={chosenCharacter?.name ?? seat.playerName}
                        className={styles.seatAvatar}
                      />
                    ) : (
                      <span className={styles.seatAvatarPlaceholder} aria-hidden="true">
                        <User size={18} />
                      </span>
                    )}

                    <div className={styles.seatBody}>
                      <div className={styles.seatNameRow}>
                        <span className={styles.seatName}>{seat.playerName}</span>
                        {isSeatHost ? (
                          <span className={styles.miniBadge}>
                            <Crown size={10} aria-hidden="true" />
                            Host
                          </span>
                        ) : null}
                        {isSeatSelf ? <span className={styles.miniBadge}>Você</span> : null}
                      </div>
                      <span className={styles.seatCharName}>
                        {chosenCharacter?.name ?? seat.characterId ?? "A escolher sobrevivente"}
                      </span>
                    </div>

                    {!seat.connected ? (
                      <span className={`${styles.readyPill} ${styles.readyPillOff}`}>
                        <WifiOff size={11} aria-hidden="true" />
                        Offline
                      </span>
                    ) : seat.ready ? (
                      <span className={`${styles.readyPill} ${styles.readyPillYes}`}>
                        <CheckCircle2 size={11} aria-hidden="true" />
                        Pronto
                      </span>
                    ) : (
                      <span className={`${styles.readyPill} ${styles.readyPillWait}`}>
                        <Clock size={11} aria-hidden="true" />
                        Aguardando
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={screenKitStyles.panel} aria-label="Chat da Companhia">
            <div className={screenKitStyles.panelHeader}>
              <h2 className={screenKitStyles.panelTitle}>Chat da Companhia</h2>
              <span className={screenKitStyles.panelMeta}>Sala local</span>
            </div>

            <div className={styles.chatMessages} aria-live="polite">
              {chatMessages.map((msg) => (
                <div key={msg.id}>
                  <span className={styles.chatAuthor}>{msg.author}:</span>
                  <span>{msg.text}</span>
                </div>
              ))}
            </div>

            <form className={styles.chatForm} onSubmit={handleSendChat}>
              <input
                type="text"
                className={styles.input}
                placeholder="Digite uma mensagem..."
                value={chatInput}
                maxLength={140}
                onChange={(e) => {
                  setChatInput(e.target.value);
                }}
              />
              <button type="submit" className={screenKitStyles.btnSecondary}>
                Enviar
              </button>
            </form>
          </section>
        </div>

        <div className={styles.rightColumn}>
          <section className={screenKitStyles.panel} aria-label="Seleção de personagem">
            <div className={screenKitStyles.panelHeader}>
              <h2 className={screenKitStyles.panelTitle}>
                <Shield size={15} color="#f1cc83" aria-hidden="true" />
                Escolher Sobrevivente
              </h2>
              <span className={screenKitStyles.panelMeta}>Sem duplicação na sala</span>
            </div>

            <div className={styles.characterGrid}>
              {characterOptions.map((character, idx) => {
                const ownerSeat = getCharacterOwnerSeat(lobby.seats, character.id);
                const isSelectedByMe = currentSeat?.characterId === character.id;
                const isTakenByOther = isCharacterTakenByOther(
                  lobby.seats,
                  character.id,
                  snapshot.playerId,
                );
                const catalogEntry = catalogById.get(character.id);
                const startingWeapons = catalogEntry
                  ? catalogEntry.startingItemIds
                      .map((id) => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
                      .join(", ")
                  : undefined;
                const blueSkill = catalogEntry?.skills.find((s) => s.unlockAt === "blue")?.name;

                return (
                  <SurvivorSelectCard
                    key={character.id}
                    characterId={character.id}
                    index={idx}
                    name={character.name}
                    role={character.role}
                    startingWeapon={startingWeapons}
                    blueSkill={blueSkill}
                    layout="horizontal"
                    selected={isSelectedByMe}
                    taken={isTakenByOther}
                    disabled={lobby.started}
                    ownerIsSelf={isSelectedByMe}
                    ownerLabel={
                      ownerSeat
                        ? isSelectedByMe
                          ? "Selecionado por você"
                          : `Escolhido por ${ownerSeat.playerName}`
                        : "Disponível"
                    }
                    onClick={() => {
                      onSelectCharacter(character.id);
                    }}
                  />
                );
              })}
            </div>
          </section>

          <div className={styles.bottomConfigGrid}>
            <section className={screenKitStyles.panel} aria-label="Seleção de cenário">
              <div className={screenKitStyles.panelHeader}>
                <h2 className={screenKitStyles.panelTitle}>
                  <MapIcon size={15} color="#f1cc83" aria-hidden="true" />
                  Cenário da Missão (0 a 10)
                </h2>
                <span className={screenKitStyles.panelMeta}>
                  {isHost ? "Controle do host" : "Definido pelo host"}
                </span>
              </div>

              <MissionSelector
                options={missionOptions}
                selectedId={lobby.scenarioId}
                disabled={!isHost || lobby.started}
                onSelect={(opt) => {
                  onSelectScenario(opt.id);
                }}
              />
            </section>

            <section className={screenKitStyles.panel} aria-label="Dificuldade da partida">
              <div className={screenKitStyles.panelHeader}>
                <h2 className={screenKitStyles.panelTitle}>
                  <Skull size={15} color="#f1cc83" aria-hidden="true" />
                  Dificuldade
                </h2>
                <span className={screenKitStyles.panelMeta}>
                  {isHost ? "Ajuste do host" : "Visualização"}
                </span>
              </div>

              <DifficultySelector
                value={lobbyDifficulty}
                layout="horizontal"
                disabled={!isHost || lobby.started}
                onChange={setLobbyDifficulty}
              />
            </section>
          </div>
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
