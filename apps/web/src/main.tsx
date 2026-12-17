import {useRoom} from './useRoom'
import React, {useState, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Heart, Zap, CircleHelp, MapPin, Crosshair, Shield, Sword, BowArrow, FlaskConical, X, Castle} from 'lucide-react'
import Board from './Board'
import Portrait from './Portrait'
import './style.css'

const levels = ['Praça da Fonte','Bosque das Cinzas','Vigília das Torres']
const heroes = ['Aldren', 'Líria']
const items = [
  {icon: Sword, name:'Espada', type:'Corpo a corpo', note:'Uma lâmina longa de aço temperado. Alcance de uma zona.'},
  {icon: Shield, name:'Escudo', type:'Proteção', note:'Madeira reforçada com ferro. Absorve um ponto de dano.'},
  {icon: BowArrow, name:'Arco', type:'À distância', note:'Feito de teixo flexível. Alcance de até três zonas.'},
  {icon: FlaskConical, name:'Elixir', type:'Consumível', note:'Um tônico de ervas raras. Recupera um ponto de vida.'}
]
function App(){
  const {hand,remaining,draw,drawn,online,active,end}=useRoom()
  const [level,change] = useState(1)
  const [selected,select] = useState(7)
  const [hero,focus] = useState(0)
  const [info,show] = useState(['',''])
  const dialog = useRef<HTMLDialogElement>(null)
  function open(title:string,body:string){
    show([title,body])
    dialog.current?.showModal()
  }
  return <>
    <header>
      <h1><Castle/>Vigília de Cinzas</h1>
      <nav aria-label="Escolher mapa">
        {levels.map((name,i)=><button title={name} key={name} aria-pressed={level===i+1} onClick={()=>{change(i+1);select(7)}}>Nível {i+1}</button>)}
      </nav>
      <button className="help" onClick={()=> open('Explorar a mesa','Escolha um nível para trocar de mapa. Toque numa zona para destacá-la. Arraste para girar a câmera e use a roda do mouse para ajustar o zoom. Selecione um retrato para consultar a ficha e toque nas cartas para ver detalhes. Na mesa online, compre cartas e passe a vez. Movimento e combate ainda são ilustrativos.') } aria-label="Ajuda"><CircleHelp/></button>
    </header>
    <main>
      <section aria-label="Mapa">
        <Board key={level} level={level} selected={selected} onSelect={select}/>
        <div className="location"><small>Mapa 0{level}</small><h2>{levels[level-1]}</h2></div>
        <div className="zone"><MapPin size={16}/> Zona {'ABC'[selected%3]}{Math.floor(selected/3)+1}</div>
      </section>
      <aside>
        <small>Companhia</small>
        <div className="tabs">
          {heroes.map((name,i)=><button key={name} aria-pressed={hero===i} onClick={()=>focus(i)}><Portrait ranger={!!i}/>{name}</button>)}
        </div>
        <div className="sheet">
          <Portrait ranger={!!hero}/>
          <div><h2>{heroes[hero]}</h2><small>{hero?'Patrulheira':'Cavaleiro'}</small></div>
        </div>
        <div className="stats">
          <span><Heart color="#ec8877" fill="#ec8877"/>Vida <b>{hero?'3/3':'4/4'}</b></span>
          <span><Zap fill="currentColor"/>Ações <b>3/3</b></span>
        </div>
        <small>Equipamento</small>
        <div className="cards">
          {items.slice(hero*2,hero*2+2).map(({name,type,note,icon:Icon})=><button key={name} onClick={()=>open(name,note)}>
            <Icon size={44} strokeWidth={1.25}/>{name}<em>{type}</em>
          </button>)}
        </div>
        <div className="trait">
          <small><Crosshair size={16}/> {hero?'Olhar aguçado':'Guarda firme'}</small>
          <p>{hero?'Ao atacar de longe, pode repetir um dado por rodada.':'Ao proteger um aliado na mesma zona, bloqueia um golpe por rodada.'}</p>
        </div>
        <div className="room"><small>{online ? active ? "Sua vez" : "Aguarde sua vez" : "Mesa desconectada"}</small>
          {online && <><p>Sua mão · {hand.join(" · ") || "vazia"}</p><div className="actions"><button disabled={!active || drawn || !remaining} onClick={draw}>Comprar ({remaining})</button><button disabled={!active} onClick={end}>Passar vez</button></div></>}
        </div>
      </aside>
    </main>
    <dialog ref={dialog}><button aria-label="Fechar" onClick={()=>dialog.current?.close()}><X/></button><h2>{info[0]}</h2><p>{info[1]}</p></dialog>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
