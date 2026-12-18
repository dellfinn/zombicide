import {useLayoutEffect, useRef, useState, type CSSProperties} from 'react'
import {faces,validRoll} from './faces'
import css from './dice.module.css'

export type DiceTrayProps = {
  results: readonly number[]
  rollId?: string | number
  history?: readonly (readonly number[])[]
  highlighted?: readonly number[]
  reducedMotion?: boolean
}

function Roll({results,highlighted=[],reducedMotion}:DiceTrayProps){
  const tray=useRef<HTMLDivElement>(null)
  const [rolling,setRolling]=useState(false)
  useLayoutEffect(()=>{
    const root=tray.current
    if(!root || reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const animations=root.getAnimations({subtree:true})
    if(!animations.length)return
    let mounted=true
    setRolling(true)
    Promise.allSettled(animations.map(a=>a.finished)).then(()=>{if(mounted)setRolling(false)})
    return ()=>{mounted=false;animations.forEach(a=>a.cancel())}
  },[reducedMotion])
  function skip(){
    tray.current?.getAnimations({subtree:true}).forEach(a=>a.finish())
    setRolling(false)
  }
  return <>
    <div ref={tray} className={css.tray} data-static={reducedMotion} aria-live="polite">
      {results.map((n,i)=>{
        const {x,y}=faces[n-1]
        const marked=highlighted.includes(i)
        const style={'--die-x':-x+'deg','--die-y':-y+'deg','--die-delay':(i%6)*45+'ms'} as CSSProperties
        return <div key={i} className={css.slot} style={style} data-highlight={marked} role="img" aria-label={`Dado ${i+1}: ${n}${marked?', em destaque':''}`}>
          <div className={css.cube}>
            {faces.map(({x,y,pips},j)=>
              <div className={css.face} key={j} style={{transform:`rotateX(${x}deg) rotateY(${y}deg) translateZ(.5em)`}}>
                {pips.map(p=><i key={p} style={{gridArea:`${Math.ceil(p/3)} / ${(p-1)%3+1}`}}/>)}
              </div>
            )}
          </div>
        </div>
      })}
    </div>
    {rolling && <button className={css.skip} onClick={skip}>Pular animação</button>}
  </>
}

export function DiceTray(props:DiceTrayProps){
  const {results,rollId,history=[]}=props
  if(!results.length)return null
  if(!validRoll(results))return <p role="alert">Resultado de dado inválido.</p>
  return <div className={css.panel}>
    <Roll key={JSON.stringify([rollId,results])} {...props}/>
    <strong>Resultado · {results.join(' · ')}</strong>
    {history.length>0 && <details><summary>Histórico de dados</summary>
      <ol>{history.map((roll,i)=><li key={i}>{validRoll(roll)?roll.join(' · '):'Inválido'}</li>)}</ol>
    </details>}
  </div>
}
