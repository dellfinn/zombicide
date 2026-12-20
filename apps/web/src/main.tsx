import { createRoot } from 'react-dom/client'
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { AppErrorBoundary } from './AppErrorBoundary'
import { installDevBrowserLogging, sendDevLog } from './devLogger'
import { ChevronLeft } from './visual/icons'
import { io } from 'socket.io-client'
import { listScenarioSummaries, type ScenarioNumber } from '../../../packages/engine/scenarios'
import {
  createSoloMatch,
  type SoloMatchConfig,
  type SoloMatchState,
} from '../../../packages/engine/singleplayer'
import { GameTable3D } from './GameTable3D'
import { GameSettingsModal, type SettingsModalTab } from './GameSettingsModal'
import { loadGameSettings, saveGameSettings, type GameSettings } from './gameSettings'
import { HomeScreen } from './visual/home'
import { LobbyView, useLobbyRoom, type SocketLike } from './visual/lobby'
import { parseRoomCodeFromSearch } from './visual/lobby/roomCode'
import {
  SinglePlayerSetup,
  clearSoloMatch,
  loadSoloMatch,
  saveSoloMatch,
  type SavedSoloMatchSummary,
} from './visual/singleplayer'
import { screenKitStyles } from './visual/ui/screenKit'
import {
  buildStudioUrl,
  isDebugStudioPath,
  parseStudioModelIdFromSearch,
} from './visual/studio/studioCatalog'

const GrimoireScreen = lazy(() =>
  import('./visual/grimoire/GrimoireScreen').then(m => ({ default: m.GrimoireScreen })),
)
const DebugStudio = lazy(() =>
  import('./visual/studio/DebugStudio').then(m => ({ default: m.DebugStudio })),
)
import Mission from './Mission'
import Collection from './Collection'
import styles from './GameApp.module.css'
import './style.css'
import './visual/ui/cursor/gameCursor.css'

type ViewMode = 'home' | 'solo_setup' | 'table3d' | 'lobby' | 'grimoire' | 'legacy2d' | 'debug_studio'

function LazyScreenFallback({ label }: { readonly label: string }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        background: 'radial-gradient(circle at 50% 35%, #1d1711 0%, #0d0c0b 75%)',
        color: '#f3ca72',
        fontFamily: "Georgia, 'Times New Roman', serif",
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        fontSize: 15,
      }}
      role="status"
      aria-live="polite"
    >
      <span>{label}</span>
    </div>
  )
}

function detectInitialMode(): ViewMode {
  if (typeof window !== 'undefined') {
    if (isDebugStudioPath(window.location.pathname, window.location.search)) {
      return 'debug_studio'
    }
    if (window.location?.search) {
      const code = parseRoomCodeFromSearch(window.location.search)
      if (code) {
        return 'lobby'
      }
    }
  }
  return 'home'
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
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsModalTab>('settings')
  const [studioReturnMode, setStudioReturnMode] = useState<Exclude<ViewMode, 'debug_studio'>>('home')
  const [studioInitialModelId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseStudioModelIdFromSearch(window.location.search) : null,
  )

  useEffect(() => {
    sendDevLog({
      level: 'nav',
      message: `Tela ativa: mode=${mode} · cenário=${scenarioNumber}`,
    })
  }, [mode, scenarioNumber])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onPopState = () => {
      if (isDebugStudioPath(window.location.pathname, window.location.search)) {
        setMode('debug_studio')
      } else if (mode === 'debug_studio') {
        setMode(studioReturnMode)
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [mode, studioReturnMode])

  const handleOpenDebugStudio = useCallback(() => {
    if (mode !== 'debug_studio') {
      setStudioReturnMode(mode)
    }
    if (typeof window !== 'undefined' && !isDebugStudioPath(window.location.pathname, window.location.search)) {
      window.history.pushState({ studio: true }, '', buildStudioUrl())
    }
    setMode('debug_studio')
  }, [mode])

  const handleCloseDebugStudio = useCallback(() => {
    if (typeof window !== 'undefined' && isDebugStudioPath(window.location.pathname, window.location.search)) {
      window.history.pushState({}, '', '/')
      document.title = 'Vigília de Cinzas'
    }
    setMode(studioReturnMode)
  }, [studioReturnMode])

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

  // Transição automática para a Mesa 3D para todos os clientes quando o host inicia a sala
  useEffect(() => {
    if (mode === 'lobby' && lobbyRoom.snapshot.lobby?.started) {
      const parsed = Number(lobbyRoom.snapshot.lobby.scenarioId.replace(/\D/g, ''))
      if (parsed >= 0 && parsed <= 10) {
        setScenarioNumber(parsed as ScenarioNumber)
      }
      setTableInstanceKey(k => k + 1)
      setMode('table3d')
    }
  }, [mode, lobbyRoom.snapshot.lobby?.started, lobbyRoom.snapshot.lobby?.scenarioId])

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

  return (
    <div className={styles.shell}>
      {mode === 'home' ? (
        <HomeScreen
          savedSolo={savedSolo}
          activeRoomCode={lobbyRoom.snapshot.roomCode}
          onContinueSolo={handleResumeSavedSolo}
          onDiscardSolo={handleDiscardSavedSolo}
          onOpenSoloSetup={() => setMode('solo_setup')}
          onOpenMultiplayer={() => setMode('lobby')}
          onOpenGrimoire={() => setMode('grimoire')}
          onOpenDebugStudio={handleOpenDebugStudio}
          onOpenSettings={() => {
            setSettingsInitialTab('settings')
            setIsSettingsOpen(true)
          }}
        />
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
            onBackHome={() => setMode('home')}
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
          onBackToSoloSetup={() =>
            setMode(lobbyRoom.snapshot.roomCode ? 'lobby' : 'solo_setup')
          }
          onOpenSystemMenu={() => {
            setSettingsInitialTab('menu')
            setIsSettingsOpen(true)
          }}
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
            onPlayOffline={() => setMode('home')}
          />
        </div>
      ) : null}

      {mode === 'grimoire' ? (
        <div className={styles.lobbyScroll}>
          <Suspense fallback={<LazyScreenFallback label="Abrindo Grimório..." />}>
            <GrimoireScreen
              onBackHome={() => setMode('home')}
              onOpenLegacy2D={() => setMode('legacy2d')}
            />
          </Suspense>
        </div>
      ) : null}

      {mode === 'legacy2d' ? (
        <div className={styles.legacyWrap}>
          <div style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={screenKitStyles.btnSecondary}
              onClick={() => setMode('grimoire')}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              Voltar ao Grimório
            </button>
          </div>
          <Mission
            key={scenarioNumber}
            index={scenarioNumber}
            extras={extras}
            add={updates => setExtras(prev => ({ ...prev, ...updates }))}
          />
          <Collection />
        </div>
      ) : null}

      {mode === 'debug_studio' ? (
        <Suspense fallback={<LazyScreenFallback label="Carregando Estúdio 3D..." />}>
          <DebugStudio
            initialModelId={studioInitialModelId}
            onBack={handleCloseDebugStudio}
          />
        </Suspense>
      ) : null}

      <GameSettingsModal
        isOpen={isSettingsOpen}
        initialTab={settingsInitialTab}
        showTableMenu={mode === 'table3d'}
        settings={settings}
        scenarios={scenarios}
        activeScenarioNumber={scenarioNumber}
        isMultiplayerRoom={Boolean(lobbyRoom.snapshot.roomCode)}
        onScenarioChange={handleScenarioChange}
        onRestartSolo={handleRestartSolo}
        onGoHome={() => setMode('home')}
        onGoSoloSetup={() => setMode('solo_setup')}
        onGoMultiplayer={() => setMode('lobby')}
        onGoGrimoire={() => setMode('grimoire')}
        onGoDebugStudio={handleOpenDebugStudio}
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
