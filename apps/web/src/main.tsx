import { createRoot } from 'react-dom/client'
import { useMemo, useState } from 'react'
import { Castle, Compass, Map as MapIcon, Users } from 'lucide-react'
import { io } from 'socket.io-client'
import { listScenarioSummaries, type ScenarioNumber } from '../../../packages/engine/scenarios'
import { GameTable3D } from './GameTable3D'
import { LobbyView, useLobbyRoom, type SocketLike } from './visual/lobby'
import Mission from './Mission'
import Collection from './Collection'
import {compileParty,localPlayers,localRoster,standardParty,type PartyAssignment} from './localParty'
import styles from './GameApp.module.css'
import './style.css'

type ViewMode = 'table3d' | 'lobby' | 'legacy2d'

function App() {
  const scenarios = useMemo(() => listScenarioSummaries(), [])
  const [mode, setMode] = useState<ViewMode>('table3d')
  const [scenarioNumber, setScenarioNumber] = useState<ScenarioNumber>(4)
  const [extras, setExtras] = useState<Record<string, string>>({})
  const [configOpen,setConfigOpen] = useState(false)
  const [playerCount,setPlayerCount] = useState(1)
  const [draft,setDraft] = useState<PartyAssignment>(standardParty)
  const [runningParty,setRunningParty] = useState(()=>compileParty(standardParty,1))
  const [local,setLocal] = useState(true)
  const [matchVersion,newMatchVersion] = useState(0)
  const pendingParty = useMemo(()=>compileParty(draft,playerCount),[draft,playerCount])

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
            onClick={() => {setMode('table3d');setConfigOpen(false)}}
          >
            <Compass size={15} aria-hidden="true" />
            Mesa 3D
          </button>

          <button type="button" className={styles.navButton}
            aria-expanded={configOpen} onClick={()=>{setMode('table3d');setConfigOpen(open=>!open)}}>
            Configurar partida local
          </button>

          <button
            type="button"
            className={`${styles.navButton} ${mode === 'lobby' ? styles.navButtonActive : ''}`}
            onClick={() => {setMode('lobby');setConfigOpen(false)}}
          >
            <Users size={15} aria-hidden="true" />
            Lobby Multiplayer
          </button>

          <button
            type="button"
            className={`${styles.navButton} ${mode === 'legacy2d' ? styles.navButtonActive : ''}`}
            onClick={() => {setMode('legacy2d');setConfigOpen(false)}}
          >
            <MapIcon size={15} aria-hidden="true" />
            Acervo 2D
          </button>
        </div>
      </header>

      {configOpen && <section className={styles.partySetup} aria-label="Configurar partida local">
        <h2>Quem controla cada sobrevivente?</h2>
        <p>Jogue sozinho ou reveze no mesmo aparelho. Uma pessoa pode assumir vários sobreviventes.</p>
        <label>Jogadores locais <select className={styles.select} value={playerCount}
          onChange={event=>{
            const next=Number(event.target.value)
            setPlayerCount(next)
            setDraft(current=>Object.fromEntries(localRoster.map((c,i)=>[
              c.id, (current[c.id]??0)>next ? 0 : i<next ? i+1 : current[c.id]??0
            ])))
          }}>
          {[1,2,3,4].map(count=><option key={count} value={count}>{count===1?'1 · Solo':count}</option>)}
        </select></label>
        <div className={styles.partyGrid}>
          {localRoster.map(character=><label key={character.id}>{character.name}
            <select className={styles.select} aria-label={`Controle de ${character.name}`} value={draft[character.id]??0}
              onChange={event=>setDraft(current=>({...current,[character.id]:Number(event.target.value)}))}>
              <option value={0}>Fora da partida</option>
              {localPlayers(playerCount).map((player,i)=><option key={player} value={i+1}>{player}</option>)}
            </select>
          </label>)}
        </div>
        {!pendingParty.valid && <p role="status">Atribua pelo menos um sobrevivente a cada jogador.</p>}
        <button type="button" className={styles.navButton} disabled={!pendingParty.valid}
          onClick={()=>{setRunningParty(pendingParty);setLocal(true);newMatchVersion(v=>v+1);setConfigOpen(false)}}>
          Iniciar partida local
        </button>
        <button type="button" className={styles.navButton} onClick={()=>setConfigOpen(false)}>Voltar à mesa</button>
      </section>}
      {mode === 'table3d' ? (
        <GameTable3D
          key={`${scenarioNumber}:${matchVersion}`}
          scenarioNumber={scenarioNumber}
          roomCode={local ? null : lobbyRoom.snapshot.roomCode}
          playerNames={local ? undefined : lobbyPlayerNames}
          localParty={local ? runningParty : undefined}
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
              if(lobbyRoom.adapter.startMatch()){
                setLocal(false)
                newMatchVersion(v=>v+1)
                setMode('table3d')
              }
            }}
            onLeave={lobbyRoom.adapter.leave}
            onRequestSync={lobbyRoom.adapter.requestSync}
            onDismissRejection={lobbyRoom.adapter.clearRejection}
            onPlayOffline={() => {setLocal(true);setConfigOpen(true);setMode('table3d')}}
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
