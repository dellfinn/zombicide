import { createRoot } from 'react-dom/client'
import { useMemo, useState } from 'react'
import { Castle, Compass, Map as MapIcon, Users } from 'lucide-react'
import { io } from 'socket.io-client'
import { listScenarioSummaries, type ScenarioNumber } from '../../../packages/engine/scenarios'
import { GameTable3D } from './GameTable3D'
import { LobbyView, useLobbyRoom, type SocketLike } from './visual/lobby'
import Mission from './Mission'
import Collection from './Collection'
import styles from './GameApp.module.css'
import './style.css'

type ViewMode = 'table3d' | 'lobby' | 'legacy2d'

function App() {
  const scenarios = useMemo(() => listScenarioSummaries(), [])
  const [mode, setMode] = useState<ViewMode>('table3d')
  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(4)
  const [extras, setExtras] = useState<Record<string, string>>({})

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

  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <div className={styles.brand}>
          <Castle size={20} color="#f1cc83" aria-hidden="true" />
          <h1 className={styles.brandTitle}>Vigília de Cinzas</h1>
          <span className={styles.brandBadge}>Mesa 3D</span>
        </div>

        <div className={styles.controls}>
          <select
            className={styles.select}
            aria-label="Escolher cenário"
            value={scenarioNumber}
            onChange={e => setScenarioNumber(Number(e.target.value) as ScenarioNumber)}
          >
            {scenarios.map(s => (
              <option key={s.id} value={s.number}>
                {s.number} · {s.name} ({s.tileCount} peças)
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`${styles.navButton} ${mode === 'table3d' ? styles.navButtonActive : ''}`}
            onClick={() => setMode('table3d')}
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
            Lobby Multiplayer
          </button>

          <button
            type="button"
            className={`${styles.navButton} ${mode === 'legacy2d' ? styles.navButtonActive : ''}`}
            onClick={() => setMode('legacy2d')}
          >
            <MapIcon size={15} aria-hidden="true" />
            Acervo 2D
          </button>
        </div>
      </header>

      {mode === 'table3d' ? (
        <GameTable3D
          key={scenarioNumber}
          scenarioNumber={scenarioNumber}
          roomCode={lobbyRoom.snapshot.roomCode}
          playerNames={lobbyPlayerNames}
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
              if (parsed >= 0 && parsed <= 4) {
                setScenarioNumber(parsed as ScenarioNumber)
              }
            }}
            onSetReady={lobbyRoom.adapter.setReady}
            onStartMatch={() => {
              lobbyRoom.adapter.startMatch()
              setMode('table3d')
            }}
            onLeave={lobbyRoom.adapter.leave}
            onRequestSync={lobbyRoom.adapter.requestSync}
            onDismissRejection={lobbyRoom.adapter.clearRejection}
            onPlayOffline={() => setMode('table3d')}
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
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
