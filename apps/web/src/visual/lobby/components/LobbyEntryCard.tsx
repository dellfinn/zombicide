import { memo, useMemo, useState, type SyntheticEvent } from "react";
import { Castle, ChevronLeft, Crown, Dices, Play, RefreshCw, Users } from "../../icons";
import { OrnateTabs, screenKitStyles } from "../../ui/screenKit";
import styles from "../LobbyView.module.css";
import { generateRoomCode, validateRoomCode } from "../roomCode";
import type { JoinRoomInput, RoomClientSnapshot } from "../types";

type EntryMode = "create" | "join";

export interface LobbyEntryCardProps {
  readonly snapshot: RoomClientSnapshot;
  readonly detectedCode: string | null;
  readonly initialPlayerName: string;
  readonly onJoin: (input: JoinRoomInput) => void;
  readonly onPlayOffline?: () => void;
}

export const LobbyEntryCard = memo(function LobbyEntryCard({
  snapshot,
  detectedCode,
  initialPlayerName,
  onJoin,
  onPlayOffline,
}: LobbyEntryCardProps) {
  const [entryMode, setEntryMode] = useState<EntryMode>(detectedCode !== null ? "join" : "create");
  const [playerName, setPlayerName] = useState(
    initialPlayerName !== "" ? initialPlayerName : (snapshot.playerName ?? ""),
  );
  const [createCode, setCreateCode] = useState(() => generateRoomCode(6));
  const [joinCode, setJoinCode] = useState(detectedCode ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const activeCodeInput = entryMode === "create" ? createCode : joinCode;
  const codeValidation = useMemo(() => validateRoomCode(activeCodeInput), [activeCodeInput]);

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

  const recentRoomCode = snapshot.roomCode;
  const recentSessionToken = snapshot.sessionToken;

  return (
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

          {recentRoomCode !== null &&
          recentRoomCode !== "" &&
          recentSessionToken !== null &&
          recentSessionToken !== "" ? (
            <div className={styles.recentSessionCard}>
              <span>
                Sessão recente disponível · Sala <strong>{recentRoomCode}</strong>
              </span>
              <button
                type="button"
                className={screenKitStyles.btnSecondary}
                onClick={() => {
                  const trimmed = playerName.trim();
                  onJoin({
                    roomCode: recentRoomCode,
                    playerName:
                      trimmed !== ""
                        ? trimmed
                        : snapshot.playerName !== null && snapshot.playerName !== ""
                          ? snapshot.playerName
                          : "Jogador",
                    sessionToken: recentSessionToken,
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
  );
});
