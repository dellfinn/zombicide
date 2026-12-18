import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Castle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Dices,
  LogOut,
  Map as MapIcon,
  Play,
  RefreshCw,
  Shield,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import {
  DEFAULT_CHARACTERS,
  DEFAULT_SCENARIOS,
  evaluateStartMatchEligibility,
  getCharacterOwnerSeat,
  isCharacterTakenByOther,
  resolveCharacterOptions,
} from './lobbyRules'
import { ReconnectBanner } from './ReconnectBanner'
import {
  buildShareableRoomUrl,
  generateRoomCode,
  parseRoomCodeFromSearch,
  validateRoomCode,
} from './roomCode'
import styles from './LobbyView.module.css'
import type { LobbyViewProps } from './types'

type EntryMode = 'create' | 'join'

function detectInitialRoomCode(explicitCode?: string | null): string | null {
  if (explicitCode) {
    const validated = validateRoomCode(explicitCode)
    if (validated.valid) {
      return validated.normalized
    }
  }
  if (typeof window !== 'undefined' && window.location?.search) {
    return parseRoomCodeFromSearch(window.location.search)
  }
  return null
}

function resolveDefaultShareBaseUrl(explicitBaseUrl?: string): string {
  if (explicitBaseUrl) {
    return explicitBaseUrl
  }
  if (typeof window !== 'undefined' && window.location?.href) {
    return window.location.href
  }
  return 'http://localhost:5173/'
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
  initialPlayerName = '',
  shareBaseUrl,
  characters = DEFAULT_CHARACTERS,
  scenarios = DEFAULT_SCENARIOS,
  minPlayers = 1,
  className,
}: LobbyViewProps) {
  const detectedCode = useMemo(
    () => detectInitialRoomCode(initialRoomCode),
    [initialRoomCode],
  )

  const [entryMode, setEntryMode] = useState<EntryMode>(
    detectedCode ? 'join' : 'create',
  )
  const [playerName, setPlayerName] = useState(
    initialPlayerName || snapshot.playerName || '',
  )
  const [createCode, setCreateCode] = useState(() => generateRoomCode(6))
  const [joinCode, setJoinCode] = useState(detectedCode ?? '')
  const [formError, setFormError] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  useEffect(() => {
    if (!copiedLink) {
      return
    }
    const timer = setTimeout(() => setCopiedLink(false), 2400)
    return () => clearTimeout(timer)
  }, [copiedLink])

  const activeCodeInput = entryMode === 'create' ? createCode : joinCode
  const codeValidation = useMemo(
    () => validateRoomCode(activeCodeInput),
    [activeCodeInput],
  )

  const lobby = snapshot.lobby
  const currentSeat = useMemo(() => {
    if (!lobby || !snapshot.playerId) {
      return null
    }
    return lobby.seats.find(seat => seat.playerId === snapshot.playerId) ?? null
  }, [lobby, snapshot.playerId])

  const isHost = Boolean(
    lobby && snapshot.playerId && lobby.hostPlayerId === snapshot.playerId,
  )

  const characterOptions = useMemo(
    () => resolveCharacterOptions(lobby?.availableCharacters ?? [], characters),
    [lobby?.availableCharacters, characters],
  )

  const startEligibility = useMemo(
    () =>
      evaluateStartMatchEligibility(lobby, snapshot.playerId, {
        minPlayers,
        starting: snapshot.startRequested,
      }),
    [lobby, snapshot.playerId, minPlayers, snapshot.startRequested],
  )

  const shareableUrl = useMemo(() => {
    const code = lobby?.roomCode ?? snapshot.roomCode
    if (!code) {
      return null
    }
    try {
      return buildShareableRoomUrl(resolveDefaultShareBaseUrl(shareBaseUrl), code)
    } catch {
      return null
    }
  }, [lobby?.roomCode, snapshot.roomCode, shareBaseUrl])

  function handleEntrySubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const trimmedName = playerName.trim()
    if (!trimmedName) {
      setFormError('Informe seu nome para entrar na vigília.')
      return
    }
    if (!codeValidation.valid) {
      setFormError(codeValidation.error ?? 'Código de sala inválido.')
      return
    }

    setFormError(null)
    onJoin({
      roomCode: codeValidation.normalized,
      playerName: trimmedName,
    })
  }

  async function handleCopyShareLink(): Promise<void> {
    if (!shareableUrl) {
      return
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareableUrl)
        setCopiedLink(true)
      }
    } catch {
      setCopiedLink(false)
    }
  }

  const rootClassName = [styles.container, className ?? '']
    .filter(Boolean)
    .join(' ')

  if (!lobby) {
    return (
      <div className={rootClassName}>
        <ReconnectBanner
          status={snapshot.status}
          roomCode={snapshot.roomCode}
          reconnectAttempt={snapshot.reconnectAttempt}
          isSyncing={snapshot.isSyncing}
          lastRejected={snapshot.lastRejected}
          onRequestSync={onRequestSync}
          onDismissRejection={onDismissRejection}
        />

        <section className={styles.heroCard} aria-label="Entrada da sala multiplayer">
          <div className={styles.heroHeader}>
            <div className={styles.brandGroup}>
              <Castle size={32} className={styles.brandIcon} aria-hidden="true" />
              <div>
                <span className={styles.eyebrow}>Sala Multiplayer</span>
                <h2 className={styles.title}>Vigília de Cinzas</h2>
                <p className={styles.subtitle}>
                  Crie uma sala privada para reunir a companhia ou entre com o código compartilhado.
                </p>
              </div>
            </div>

            {onPlayOffline && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={onPlayOffline}
              >
                <Shield size={16} aria-hidden="true" />
                Jogar offline / local
              </button>
            )}
          </div>

          <form className={styles.entryForm} onSubmit={handleEntrySubmit} noValidate>
            <div className={styles.modeTabs} role="tablist" aria-label="Modo de entrada">
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'create'}
                className={`${styles.modeTab} ${entryMode === 'create' ? styles.modeTabActive : ''}`}
                onClick={() => {
                  setEntryMode('create')
                  setFormError(null)
                }}
              >
                <Crown size={16} aria-hidden="true" />
                Criar sala privada
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === 'join'}
                className={`${styles.modeTab} ${entryMode === 'join' ? styles.modeTabActive : ''}`}
                onClick={() => {
                  setEntryMode('join')
                  setFormError(null)
                }}
              >
                <Users size={16} aria-hidden="true" />
                Entrar por código
              </button>
            </div>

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
                  onChange={event => {
                    setPlayerName(event.target.value)
                    if (formError) setFormError(null)
                  }}
                />
                <p className={styles.fieldHint}>
                  Visível para os demais jogadores na lista de assentos.
                </p>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="lobby-room-code">
                  {entryMode === 'create' ? 'Código da nova sala' : 'Código da sala'}
                </label>
                <div className={styles.inputRow}>
                  <input
                    id="lobby-room-code"
                    className={`${styles.input} ${styles.codeInput}`}
                    type="text"
                    value={activeCodeInput}
                    maxLength={16}
                    placeholder="EX: CINZAS"
                    onChange={event => {
                      const nextValue = event.target.value
                      if (entryMode === 'create') {
                        setCreateCode(nextValue)
                      } else {
                        setJoinCode(nextValue)
                      }
                      if (formError) setFormError(null)
                    }}
                  />
                  {entryMode === 'create' && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() => setCreateCode(generateRoomCode(6))}
                      title="Gerar outro código"
                      aria-label="Gerar novo código de sala"
                    >
                      <Dices size={16} aria-hidden="true" />
                      Gerar
                    </button>
                  )}
                </div>
                {activeCodeInput.trim().length > 0 && !codeValidation.valid ? (
                  <p className={styles.fieldError}>{codeValidation.error}</p>
                ) : (
                  <p className={styles.fieldHint}>
                    3 a 16 caracteres alfanuméricos. Link direto usa <code>?sala=...</code>.
                  </p>
                )}
              </div>
            </div>

            {formError && (
              <p className={styles.fieldError} role="alert">
                {formError}
              </p>
            )}

            <div className={styles.entryActions}>
              <span className={styles.fieldHint}>
                {detectedCode
                  ? `Código ${detectedCode} detectado no link da sala.`
                  : 'Sessões usam token persistido para reconexão automática.'}
              </span>

              <button
                type="submit"
                className={styles.primaryButton}
                disabled={snapshot.status === 'connecting'}
              >
                <Play size={16} aria-hidden="true" />
                {snapshot.status === 'connecting'
                  ? 'Conectando...'
                  : entryMode === 'create'
                    ? 'Criar e entrar na sala'
                    : 'Entrar na sala'}
              </button>
            </div>
          </form>
        </section>
      </div>
    )
  }

  const connectedCount = lobby.seats.filter(seat => seat.connected).length
  const readyCount = lobby.seats.filter(seat => seat.connected && seat.ready).length

  return (
    <div className={rootClassName}>
      <ReconnectBanner
        status={snapshot.status}
        roomCode={lobby.roomCode}
        reconnectAttempt={snapshot.reconnectAttempt}
        isSyncing={snapshot.isSyncing}
        lastRejected={snapshot.lastRejected}
        onRequestSync={onRequestSync}
        onDismissRejection={onDismissRejection}
      />

      <section className={styles.panel} aria-label="Cabeçalho da sala">
        <div className={styles.roomHeader}>
          <div>
            <span className={styles.eyebrow}>Sala Privada</span>
            <div className={styles.brandGroup}>
              <h2 className={styles.title}>Preparação da Companhia</h2>
              <span className={styles.roomCodeBadge} aria-label={`Código da sala ${lobby.roomCode}`}>
                {lobby.roomCode}
              </span>
            </div>
          </div>

          <div className={styles.headerActions}>
            <span
              className={`${styles.statusPill} ${
                snapshot.status === 'connected'
                  ? styles.statusOnline
                  : styles.statusWarn
              }`}
            >
              {snapshot.status === 'connected' ? (
                <Wifi size={13} aria-hidden="true" />
              ) : (
                <WifiOff size={13} aria-hidden="true" />
              )}
              {snapshot.status === 'connected'
                ? 'Conectado'
                : snapshot.status === 'reconnecting'
                  ? 'Reconectando'
                  : 'Desconectado'}
            </span>

            {shareableUrl && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={handleCopyShareLink}
              >
                {copiedLink ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                {copiedLink ? 'Link copiado' : 'Copiar link'}
              </button>
            )}

            {onRequestSync && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={onRequestSync}
                disabled={snapshot.isSyncing}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Sincronizar
              </button>
            )}

            {onLeave && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={onLeave}
              >
                <LogOut size={15} aria-hidden="true" />
                Sair
              </button>
            )}
          </div>
        </div>
      </section>

      <div className={styles.lobbyGrid}>
        <section className={styles.panel} aria-label="Jogadores conectados">
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Assentos da Sala</h3>
            <span className={styles.panelMeta}>
              {readyCount}/{connectedCount} prontos
            </span>
          </div>

          <ul className={styles.seatList}>
            {lobby.seats.map(seat => {
              const isSeatHost = seat.playerId === lobby.hostPlayerId
              const isSeatSelf = seat.playerId === snapshot.playerId
              const chosenCharacter = seat.characterId
                ? characterOptions.find(item => item.id === seat.characterId)
                : null

              const seatClass = [
                styles.seatItem,
                isSeatSelf ? styles.seatItemSelf : '',
                !seat.connected ? styles.seatItemDisconnected : '',
              ]
                .filter(Boolean)
                .join(' ')

              return (
                <li key={seat.playerId} className={seatClass}>
                  <div className={styles.seatTop}>
                    <div className={styles.seatIdentity}>
                      <span className={styles.seatName}>{seat.playerName}</span>
                    </div>
                    <div className={styles.seatBadges}>
                      {isSeatHost && (
                        <span className={styles.hostTag}>
                          <Crown size={11} aria-hidden="true" />
                          Host
                        </span>
                      )}
                      {isSeatSelf && <span className={styles.selfTag}>Você</span>}
                    </div>
                  </div>

                  <div className={styles.seatDetails}>
                    <span>
                      Personagem:{' '}
                      <strong>
                        {chosenCharacter?.name ?? seat.characterId ?? 'A escolher'}
                      </strong>
                    </span>

                    <div className={styles.seatBadges}>
                      {!seat.connected ? (
                        <span className={styles.offlineTag}>
                          <WifiOff size={11} aria-hidden="true" />
                          Desconectado
                        </span>
                      ) : seat.ready ? (
                        <span className={styles.readyTag}>
                          <CheckCircle2 size={11} aria-hidden="true" />
                          Pronto
                        </span>
                      ) : (
                        <span className={styles.pendingTag}>
                          <Clock size={11} aria-hidden="true" />
                          Aguardando
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <div className={styles.rightColumn}>
          <section className={styles.panel} aria-label="Seleção de personagem">
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitle}>Escolher Sobrevivente</h3>
              <span className={styles.panelMeta}>Sem duplicação na sala</span>
            </div>

            <div className={styles.characterGrid}>
              {characterOptions.map(character => {
                const ownerSeat = getCharacterOwnerSeat(lobby.seats, character.id)
                const isSelectedByMe =
                  currentSeat?.characterId === character.id
                const isTakenByOther = isCharacterTakenByOther(
                  lobby.seats,
                  character.id,
                  snapshot.playerId,
                )

                const cardClass = [
                  styles.characterCard,
                  isSelectedByMe ? styles.characterCardSelected : '',
                  isTakenByOther ? styles.characterCardTaken : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <button
                    key={character.id}
                    type="button"
                    className={cardClass}
                    aria-pressed={isSelectedByMe}
                    disabled={isTakenByOther || lobby.started}
                    onClick={() => onSelectCharacter(character.id)}
                  >
                    <span className={styles.characterRole}>{character.role}</span>
                    <span className={styles.characterName}>{character.name}</span>
                    <span className={styles.characterSummary}>
                      {character.summary}
                    </span>
                    {ownerSeat && (
                      <span className={styles.characterOwner}>
                        {isSelectedByMe
                          ? 'Selecionado por você'
                          : `Escolhido por ${ownerSeat.playerName}`}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          <section className={styles.panel} aria-label="Seleção de cenário">
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitle}>
                <MapIcon
                  size={17}
                  style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  aria-hidden="true"
                />
                Cenário da Missão (0 a 4)
              </h3>
              <span className={styles.panelMeta}>
                {isHost ? 'Controle do host' : 'Definido pelo host'}
              </span>
            </div>

            <div className={styles.scenarioList}>
              {scenarios.map(scenario => {
                const isSelected = lobby.scenarioId === scenario.id
                const cardClass = [
                  styles.scenarioCard,
                  isSelected ? styles.scenarioCardSelected : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <button
                    key={scenario.id}
                    type="button"
                    className={cardClass}
                    aria-pressed={isSelected}
                    disabled={!isHost || lobby.started}
                    onClick={() => onSelectScenario(scenario.id)}
                  >
                    <span className={styles.scenarioIndex}>
                      Missão {scenario.index} · {scenario.tileCount} peças
                    </span>
                    <span className={styles.scenarioName}>{scenario.name}</span>
                    <span className={styles.scenarioSummary}>
                      {scenario.summary}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      </div>

      <footer className={styles.footerBar}>
        <p className={styles.footerHint}>
          {startEligibility.canStart
            ? 'Companhia pronta. Você pode iniciar a partida.'
            : startEligibility.primaryMessage}
        </p>

        <div className={styles.footerActions}>
          {onPlayOffline && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onPlayOffline}
            >
              Modo offline
            </button>
          )}

          {currentSeat && !lobby.started && (
            <button
              type="button"
              className={`${styles.secondaryButton} ${
                currentSeat.ready ? styles.readyActiveButton : ''
              }`}
              disabled={!currentSeat.characterId}
              onClick={() => onSetReady(!currentSeat.ready)}
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {currentSeat.ready ? 'Pronto (cancelar)' : 'Marcar como pronto'}
            </button>
          )}

          <button
            type="button"
            className={styles.primaryButton}
            disabled={!startEligibility.canStart}
            onClick={onStartMatch}
          >
            <Play size={16} aria-hidden="true" />
            {snapshot.startRequested
              ? 'Iniciando...'
              : lobby.started
                ? 'Partida iniciada'
                : 'Iniciar Partida'}
          </button>
        </div>
      </footer>
    </div>
  )
}
