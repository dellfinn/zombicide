import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppErrorBoundary } from './AppErrorBoundary'
import { installDevBrowserLogging, sendDevLog } from './devLogger'
import {
  Castle,
  Compass,
  Map as MapIcon,
  RotateCcw,
  Settings,
  User,
  Users,
  X,
} from './visual/icons'
import { io } from 'socket.io-client'
import { listScenarioSummaries, type ScenarioNumber } from '../../../packages/engine/scenarios'
import {
  SOLO_DIFFICULTY_META,
  createSoloMatch,
  type SoloMatchConfig,
  type SoloMatchState,
} from '../../../packages/engine/singleplayer'
import { GameTable3D } from './GameTable3D'
import { GameSettingsModal } from './GameSettingsModal'
import { loadGameSettings, saveGameSettings, type GameSettings } from './gameSettings'
import { LobbyView, useLobbyRoom, type SocketLike } from './visual/lobby'
import { parseRoomCodeFromSearch } from './visual/lobby/roomCode'
import {
  SinglePlayerSetup,
  clearSoloMatch,
  loadSoloMatch,
  saveSoloMatch,
  type SavedSoloMatchSummary,
} from './visual/singleplayer'
import Mission from './Mission'
import Collection from './Collection'
import styles from './GameApp.module.css'
import './style.css'
import './visual/ui/cursor/gameCursor.css'

type ViewMode = 'solo_setup' | 'table3d' | 'lobby' | 'legacy2d'

function detectInitialMode(): ViewMode {
  if (typeof window !== 'undefined' && window.location?.search) {
    const code = parseRoomCodeFromSearch(window.location.search)
    if (code) {
      return 'lobby'
    }
  }
  return 'solo_setup'
}

installDevBrowserLogging()

function App() {
  const scenarios = useMemo(() => listScenarioSummaries(), [])
  const [mode, setMode] = useState<ViewMode>(() => detectInitialMode())
  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(4)
  const [extras, setExtras] = useState<Record<string, string>>({})
  const [savedSolo, setSavedSolo] = useState<SavedSoloMatchSummary | null>(() => loadSoloMatch())
  const [activeSoloConfig, setActiveSoloConfig] = useState<SoloMatchConfig | null>(null)
  const [activeSoloState, setActiveSoloState] = useState<SoloMatchState | null>(null)
  const [tableInstanceKey, setTableInstanceKey] = useState<number>(1)
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings())
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isSystemMenuOpen, setIsSystemMenuOpen] = useState(false)

  useEffect(() => {
    sendDevLog({
      level: 'nav',
      message: `Tela ativa: mode=${mode} · cenário=${scenarioNumber}`,
    })
  }, [mode, scenarioNumber])

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings(prev => {
      const next: GameSettings = { ...prev, ...patch }
      saveGameSettings(next)
      return next
    })
  }, [])

  const lobbyOptions = useMemo(
    () => ({
      socketFactory: () => io() as unknown as SocketLike,
    }),
    [],
  )
  const lobbyRoom = useLobbyRoom(lobbyOptions)

  const lobbyPlayerNames = useMemo(
    () => lobbyRoom.snapshot.lobby?.seats.map(s => s.playerName) ?? undefined,
    [lobbyRoom.snapshot.lobby?.seats],
  )

  const handleSoloStateChange = useCallback((nextState: SoloMatchState) => {
    setActiveSoloState(nextState)
    if (nextState.match.mission.status === 'in_progress') {
      saveSoloMatch(nextState)
      setSavedSolo({ state: nextState, savedAt: new Date().toISOString() })
    } else {
      clearSoloMatch()
      setSavedSolo(null)
    }
  }, [])

  const handleStartSolo = useCallback((config: SoloMatchConfig) => {
    const fresh = createSoloMatch(config)
    saveSoloMatch(fresh)
    setSavedSolo({ state: fresh, savedAt: new Date().toISOString() })
    setActiveSoloConfig(config)
    setActiveSoloState(fresh)
    setScenarioNumber(fresh.match.scenarioNumber)
    setTableInstanceKey(k => k + 1)
    setMode('table3d')
  }, [])

  const handleResumeSavedSolo = useCallback(() => {
    const loaded = loadSoloMatch()
    if (!loaded) return
    setSavedSolo(loaded)
    setActiveSoloState(loaded.state)
    setActiveSoloConfig({
      scenarioId: loaded.state.match.scenarioNumber,
      characterIds: loaded.state.match.participants.map(p => p.characterId),
      difficulty: loaded.state.difficulty,
      seed: loaded.state.match.seed,
    })
    setScenarioNumber(loaded.state.match.scenarioNumber)
    setTableInstanceKey(k => k + 1)
    setMode('table3d')
  }, [])

  const handleDiscardSavedSolo = useCallback(() => {
    clearSoloMatch()
    setSavedSolo(null)
  }, [])

  const handleRestartSolo = useCallback(() => {
    const baseConfig: SoloMatchConfig = activeSoloConfig ?? {
      scenarioId: scenarioNumber,
      characterIds: ['clovis', 'nelly', 'baldric'],
      difficulty: 'normal',
    }
    handleStartSolo({
      ...baseConfig,
      seed: Date.now() % 1_000_000,
    })
  }, [activeSoloConfig, scenarioNumber, handleStartSolo])

  const handleScenarioChange = useCallback(
    (nextScenario: ScenarioNumber) => {
      setScenarioNumber(nextScenario)
      if (mode === 'table3d' && !lobbyRoom.snapshot.roomCode) {
        const nextConfig: SoloMatchConfig = {
          scenarioId: nextScenario,
          characterIds:
            activeSoloConfig?.characterIds ?? ['clovis', 'nelly', 'baldric'],
          difficulty: activeSoloConfig?.difficulty ?? 'normal',
          seed: Date.now() % 1_000_000,
        }
        handleStartSolo(nextConfig)
      }
    },
    [mode, lobbyRoom.snapshot.roomCode, activeSoloConfig, handleStartSolo],
  )

  const badgeText = lobbyRoom.snapshot.roomCode
    ? `Sala ${lobbyRoom.snapshot.roomCode}`
    : mode === 'table3d' && activeSoloState
      ? `Solo · ${SOLO_DIFFICULTY_META[activeSoloState.difficulty].label}`
      : mode === 'solo_setup'
        ? 'Single Player'
        : 'Mesa 3D'

  return (
    <div className={styles.shell}>
      {mode !== 'table3d' ? (
        <header className={styles.topBar}>
          <div className={styles.brand}>
            <Castle size={20} color="#f1cc83" aria-hidden="true" />
            <h1 className={styles.brandTitle}>Vigília de Cinzas</h1>
            <span className={styles.brandBadge}>{badgeText}</span>
          </div>

          <div className={styles.controls}>
            <select
              className={styles.select}
              aria-label="Escolher cenário"
              value={scenarioNumber}
              onChange={e => handleScenarioChange(Number(e.target.value) as ScenarioNumber)}
            >
              {scenarios.map(s => (
                <option key={s.id} value={s.number}>
                  {s.number} · {s.name} ({s.tileCount} peças)
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`${styles.navButton} ${mode === 'solo_setup' ? styles.navButtonActive : ''}`}
              onClick={() => setMode('solo_setup')}
            >
              <User size={15} aria-hidden="true" />
              Single Player
            </button>

            <button
              type="button"
              className={styles.navButton}
              onClick={() => {
                if (!activeSoloState && !lobbyRoom.snapshot.roomCode) {
                  handleStartSolo({
                    scenarioId: scenarioNumber,
                    characterIds: ['clovis', 'nelly', 'baldric'],
                    difficulty: 'normal',
                    seed: 2026 + scenarioNumber * 97,
                  })
                } else {
                  setMode('table3d')
                }
              }}
            >
              <Compass size={15} aria-hidden="true" />
              Mesa 3D
            </button>

            <button
              type="button"
              className={`${styles.navButton} ${mode === 'lobby' ? styles.navButtonActive : ''}`}
              onClick={() => setMode('lobby')}
            >
              <Users size={15} aria-hidden="true" />
              Multiplayer
            </button>

            <button
              type="button"
              className={`${styles.navButton} ${mode === 'legacy2d' ? styles.navButtonActive : ''}`}
              onClick={() => setMode('legacy2d')}
            >
              <MapIcon size={15} aria-hidden="true" />
              Acervo 2D
            </button>

            <button
              type="button"
              className={`${styles.navButton} ${isSettingsOpen ? styles.navButtonActive : ''}`}
              aria-label="Configurações do jogo"
              aria-haspopup="dialog"
              aria-expanded={isSettingsOpen}
              onClick={() => setIsSettingsOpen(prev => !prev)}
            >
              <Settings size={15} aria-hidden="true" />
              Configurações
            </button>
          </div>
        </header>
      ) : null}

      {mode === 'solo_setup' ? (
        <div className={styles.lobbyScroll}>
          <SinglePlayerSetup
            initialScenarioNumber={scenarioNumber}
            savedMatch={savedSolo}
            onStartSolo={handleStartSolo}
            onResumeSaved={handleResumeSavedSolo}
            onDiscardSaved={handleDiscardSavedSolo}
            onOpenMultiplayer={() => setMode('lobby')}
          />
        </div>
      ) : null}

      {mode === 'table3d' ? (
        <GameTable3D
          key={`${tableInstanceKey}-${scenarioNumber}`}
          scenarioNumber={scenarioNumber}
          roomCode={lobbyRoom.snapshot.roomCode}
          playerNames={lobbyPlayerNames}
          soloConfig={activeSoloConfig}
          initialSoloState={lobbyRoom.snapshot.roomCode ? null : activeSoloState}
          onSoloStateChange={handleSoloStateChange}
          onRestartSolo={handleRestartSolo}
          onBackToSoloSetup={() => setMode('solo_setup')}
          onOpenSystemMenu={() => setIsSystemMenuOpen(true)}
          settings={settings}
        />
      ) : null}

      {mode === 'lobby' ? (
        <div className={styles.lobbyScroll}>
          <LobbyView
            snapshot={lobbyRoom.snapshot}
            onJoin={lobbyRoom.adapter.join}
            onSelectCharacter={lobbyRoom.adapter.selectCharacter}
            onSelectScenario={scenarioId => {
              lobbyRoom.adapter.selectScenario(scenarioId)
              const parsed = Number(scenarioId.replace(/\D/g, ''))
              if (parsed >= 0 && parsed <= 10) {
                setScenarioNumber(parsed as ScenarioNumber)
              }
            }}
            onSetReady={lobbyRoom.adapter.setReady}
            onStartMatch={() => {
              if (lobbyRoom.adapter.startMatch()) {
                setTableInstanceKey(k => k + 1)
                setMode('table3d')
              }
            }}
            onLeave={lobbyRoom.adapter.leave}
            onRequestSync={lobbyRoom.adapter.requestSync}
            onDismissRejection={lobbyRoom.adapter.clearRejection}
            onPlayOffline={() => setMode('solo_setup')}
          />
        </div>
      ) : null}

      {mode === 'legacy2d' ? (
        <div className={styles.legacyWrap}>
          <Mission
            key={scenarioNumber}
            index={scenarioNumber}
            extras={extras}
            add={updates => setExtras(prev => ({ ...prev, ...updates }))}
          />
          <Collection />
        </div>
      ) : null}

      {isSystemMenuOpen ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) setIsSystemMenuOpen(false)
          }}
        >
          <div
            className={styles.settingsDialog}
            role="dialog"
            aria-modal="true"
            aria-label="Menu da Mesa"
          >
            <div className={styles.settingsHeader}>
              <div className={styles.settingsTitleRow}>
                <Castle size={18} color="#f1cc83" aria-hidden="true" />
                <h2 className={styles.settingsTitle}>Vigília de Cinzas · Menu da Mesa</h2>
              </div>
              <button
                type="button"
                className={styles.settingsCloseButton}
                onClick={() => setIsSystemMenuOpen(false)}
                aria-label="Fechar menu da mesa"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.settingsBody}>
              <div className={styles.systemMenuSelectWrap}>
                <label className={styles.systemMenuLabel} htmlFor="menu-scenario-select">
                  Cenário ativo
                </label>
                <select
                  id="menu-scenario-select"
                  className={styles.select}
                  value={scenarioNumber}
                  onChange={e => {
                    handleScenarioChange(Number(e.target.value) as ScenarioNumber)
                    setIsSystemMenuOpen(false)
                  }}
                >
                  {scenarios.map(s => (
                    <option key={s.id} value={s.number}>
                      {s.number} · {s.name} ({s.tileCount} peças)
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.systemMenuList}>
                {!lobbyRoom.snapshot.roomCode ? (
                  <button
                    type="button"
                    className={styles.systemMenuRow}
                    onClick={() => {
                      handleRestartSolo()
                      setIsSystemMenuOpen(false)
                    }}
                  >
                    <span className={styles.systemMenuRowLeft}>
                      <RotateCcw size={15} aria-hidden="true" />
                      Reiniciar Partida Solo
                    </span>
                  </button>
                ) : null}

                <button
                  type="button"
                  className={styles.systemMenuRow}
                  onClick={() => {
                    setIsSystemMenuOpen(false)
                    setMode('solo_setup')
                  }}
                >
                  <span className={styles.systemMenuRowLeft}>
                    <User size={15} aria-hidden="true" />
                    Configurar Nova Partida Solo
                  </span>
                </button>

                <button
                  type="button"
                  className={styles.systemMenuRow}
                  onClick={() => {
                    setIsSystemMenuOpen(false)
                    setMode('lobby')
                  }}
                >
                  <span className={styles.systemMenuRowLeft}>
                    <Users size={15} aria-hidden="true" />
                    Multiplayer / Sala
                  </span>
                </button>

                <button
                  type="button"
                  className={styles.systemMenuRow}
                  onClick={() => {
                    setIsSystemMenuOpen(false)
                    setMode('legacy2d')
                  }}
                >
                  <span className={styles.systemMenuRowLeft}>
                    <MapIcon size={15} aria-hidden="true" />
                    Abrir Acervo 2D
                  </span>
                </button>

                <button
                  type="button"
                  className={styles.systemMenuRow}
                  onClick={() => {
                    setIsSystemMenuOpen(false)
                    setIsSettingsOpen(true)
                  }}
                >
                  <span className={styles.systemMenuRowLeft}>
                    <Settings size={15} aria-hidden="true" />
                    Configurações do Jogo
                  </span>
                </button>
              </div>
            </div>

            <div className={styles.settingsFooter}>
              Câmera: Arrastar (Pan) · Botão direito (Girar) · Scroll (Zoom) · R (Reset) · F (Enquadrar)
            </div>
          </div>
        </div>
      ) : null}

      <GameSettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary contextLabel="Vigília de Cinzas">
    <App />
  </AppErrorBoundary>,
)
