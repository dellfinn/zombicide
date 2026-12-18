import {useEffect,useRef,useState} from 'react'
import {DEFAULT_REFERENCE_TEXTURES,LOCAL_REFERENCE_TEXTURES} from './visual/board/referenceTextures'

// Ordem de leitura. Ângulos horários em relação aos arquivos fornecidos.
export const missions = [
  {name:'Dança Macabra',tiles:['9R','4V'],angles:[90,90]},
  {name:'A Grande Caçada',tiles:['2R','8V','9V','1V'],angles:[270,180,90,90]},
  {name:'O Livro Negro',tiles:['8R','5R','4V','7V'],angles:[270,90,0,180]},
  {name:'Os Pastores',tiles:['3V','1R','4V','2R','5R','9V'],angles:[0,270,0,270,270,0]},
  {name:'Fome',tiles:['8R','3R','6R','2R','5R','1R'],angles:[270,0,0,0,180,0]},
]
const size=1200
const partialFaces=new Set(['1V','2R','6R'])

export default function Mission({index,extras,add}:{index:number,extras:Record<string,string>,add:(files:Record<string,string>)=>void}){
  const sources={...DEFAULT_REFERENCE_TEXTURES,...extras}
  const status=(id:string)=>!sources[id]?'ausente':!extras[id]&&!LOCAL_REFERENCE_TEXTURES[id]&&partialFaces.has(id)?'parcial':'completa'
  const credit=(id:string)=>extras[id]?'Imagem importada nesta aba':LOCAL_REFERENCE_TEXTURES[id]?'Arte oficial de Black Plague · referência local de desenvolvimento':'Arquivo de referência'
  const {tiles,angles,name}=missions[index]
  const ref=useRef<HTMLCanvasElement>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const [focus,setFocus]=useState(0)
  const [ready,setReady]=useState(false)
  const [error,setError]=useState(false)
  const [detail,setDetail]=useState(true)
  const rows=tiles.length/2
  const [notice,note]=useState('')
  const input=useRef<HTMLInputElement>(null)
  async function attach(files:File[]){
    const updates:Record<string,string>={}
    for(const file of files){
      const id=file.name.split('.')[0].toUpperCase()
      if(!/^[1-9][RV]$/.test(id)||!/^image\/(jpeg|webp|png)$/.test(file.type))continue
      const img=new Image()
      img.src=URL.createObjectURL(file)
      try{
        await img.decode()
        if(img.naturalWidth===img.naturalHeight && !updates[id])updates[id]=img.src
      }catch{ /* Mostrar a contagem após validar o conjunto. */ }
      if(updates[id]!==img.src)URL.revokeObjectURL(img.src)
    }
    const count=Object.keys(updates).length
    note(count+' face(s) carregada(s) nesta aba. '+(files.length-count)+' ignorada(s). Use imagens quadradas como 8R.png.')
    if(count)add(updates)
  }
  useEffect(()=>{
    let cancelled=false
    setReady(false)
    setError(false)
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')!
    ctx.clearRect(0,0,canvas.width,canvas.height)
    Promise.all(tiles.map(async id=>{
      if(!sources[id])return null
      const img=new Image()
      img.src=sources[id]
      await img.decode()
      return img
    })).then(images=>{
      if(cancelled)return
      ctx.imageSmoothingEnabled=true
      ctx.imageSmoothingQuality='high'
      images.forEach((img,i)=>{
        if(!img)return
        ctx.save()
        ctx.translate((i%2+.5)*size,(Math.floor(i/2)+.5)*size)
        ctx.rotate(angles[i]*Math.PI/180)
        ctx.beginPath()
        ctx.rect(-size/2,-size/2,size,size)
        ctx.clip()
        if(detail)ctx.filter='url(#detail)'
        ctx.drawImage(img,-size/2,-size/2,size,size*img.height/img.width)
        ctx.restore()
      })
      setReady(true)
    }).catch(()=>{if(!cancelled)setError(true)})
    return ()=>{cancelled=true}
  },[tiles,angles,detail,extras])
  function download(){
    ref.current!.toBlob(blob=>{
      if(!blob)return
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='missao-'+index+'.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    })
  }
  const id=tiles[focus]
  return <div className="mission">
    <svg width="0" height="0" style={{position:'absolute'}}><filter id="detail" colorInterpolationFilters="sRGB">
      <feConvolveMatrix order="3" kernelMatrix="0 -1 0 -1 12 -1 0 -1 0" divisor="8" preserveAlpha="true"/>
    </filter></svg>
    <small>Manual · pág. {39+index} · {tiles.filter(t=>sources[t]).length}/{tiles.length} faces disponíveis</small>
    <div className="surface">
      <div className="layout" style={{aspectRatio:'2/'+rows,width:'min(100%, '+200/rows+'cqh)'}}>
        <canvas ref={ref} width={size*2} height={size*rows} data-ready={ready?index:undefined} aria-label={name}/>
        {tiles.map((tile,i)=>{
          const label=tile+' · '+status(tile)
          return <button key={tile} title={label} className={sources[tile]?'piece':'piece missing'}
            onClick={()=>{setFocus(i);dialog.current?.showModal()}}>
            <span>{status(tile)==='completa'?tile:label}</span></button>
        })}
      </div>
    </div>
    <div className="tools">
      <input type="file" multiple hidden ref={input} id="faces" accept="image/jpeg,image/webp,image/png" onChange={e=>{attach(Array.from(e.target.files??[]));e.target.value=""}}/>
      <button title="Arquivos quadrados como 8R.png" onClick={()=>input.current?.click()}>Importar faces</button>
      <button aria-pressed={detail} onClick={()=>setDetail(!detail)}>Nitidez {detail?'ativa':'desligada'}</button>
      <button disabled={!ready||!tiles.some(t=>sources[t])} onClick={download}>Baixar PNG</button>
    </div>
    <div>{error?'Falha ao carregar as peças.':notice||'As faixas indicam áreas sem imagem. Clique para inspecionar.'}</div>
    <dialog className="inspect" ref={dialog}>
      <button onClick={()=>dialog.current?.close()}>Fechar</button>
      <h2>{id} · {status(id)}</h2>
      {sources[id]?<><p>{credit(id)} · giro na mesa de {angles[focus]}°</p><img alt={id} src={sources[id]}/></>:<p>Falta a imagem desta face.</p>}
    </dialog>
  </div>
}
