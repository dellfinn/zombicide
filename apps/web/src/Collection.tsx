import {useState,useRef,useEffect} from 'react'
const portraits=import.meta.glob('../../../references/characters/*.{jpg,png}',{eager:true,import:'default'}) as Record<string,string>
const labels:Record<string,string>={
  '8c2cfc15023f277671d5a226697a3263.jpg':'Baldric',
  'ann.jpg':'Ann · evento',
  'ec096ad5f7ca9d74fa8d8af52e624879.jpg':'Clovis',
  'images.jpg':'Samson',
  'pic2545454.png':'Nelly'
}
function Portraits(){
  return <details>
    <summary>Personagens · {Object.keys(portraits).length} referências</summary>
    <div className="portraits">{Object.entries(portraits).map(([path,url])=>{
      const file=path.split('/').pop()!
      return <a href={url} key={path} target="_blank" rel="noreferrer">
        <img alt={labels[file]??file} src={url}/>{labels[file]??file}
      </a>
    })}</div>
  </details>
}

// Inventário físico, p. 4. IDs E são locais, não correspondem a nomes de arquivos da editora.
const items:[string,number][]=[
  ['Aaahh!!',4],['Adaga',4],['Água',2],['Arco Curto',1],['Arco Curto inicial',1],
  ['Arco Longo',2],['Armadura de Couro',2],['Armadura de Placas',1],['Besta',2],
  ['Besta de Mão',2],['Besta de Repetição',2],['Besta Orc',1],['Bílis de Dragão',4],
  ['Bola de Fogo',2],['Carne Seca',2],['Cota de Malha',2],['Cura',1],['Escudo',2],
  ['Espada',2],['Espada Curta',1],['Espada Curta inicial',3],['Explosão de Mana',1],
  ['Explosão de Mana inicial',1],['Espada Longa',2],['Inferno',1],['Invisibilidade',1],
  ['Maçãs',2],['Machado',2],['Martelo',1],['Martelo inicial',1],['Muitas Flechas',3],
  ['Muitos Virotes',3],['Rajada Fatal',2],['Repulsão',1],['Relâmpago',2],['Tocha',4],['Velocidade',1]
]
const number=(i:number)=>String(i+1).padStart(2,'0')
const cards=[
  ...items.flatMap(([name,count])=>Array<string>(count).fill(name)).map((name,i)=>({id:'E'+number(i),name})),
  ...Array.from({length:54},(_,i)=>({id:'Z'+number(i),name:'Zumbi '+number(i)}))
]
const pips=['','4','08','048','0268','02468','023568']

function Scan({file,id}:{file:File,id:string}){
  const [url,setUrl]=useState('')
  useEffect(()=>{
    const src=URL.createObjectURL(file)
    setUrl(src)
    return ()=>URL.revokeObjectURL(src)
  },[file])
  return url?<a href={url} target="_blank" rel="noreferrer"><img src={url} alt={id}/></a>:null
}

export default function Collection(){
  const [dice,roll]=useState<number[]>([])
  const [files,setFiles]=useState<Record<string,File>>({})
  const [message,report]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  async function load(list:FileList|null){
    const input=Array.from(list??[])
    const accepted:Record<string,File>={}
    for(const file of input){
      const id=file.name.split('.')[0].toUpperCase()
      if(!cards.some(c=>c.id===id)||!/^image\/(jpeg|png|webp)$/.test(file.type))continue
      try{
        const bitmap=await createImageBitmap(file)
        bitmap.close()
        accepted[id]=file
      }catch{continue}
    }
    setFiles(prev=>({...prev,...accepted}))
    report((input.length-Object.keys(accepted).length)+' arquivo(s) ignorado(s) ou repetido(s).')
  }
  return <div className="kit">
    <div className="actions">
      <button onClick={()=>roll(Array.from({length:6},()=>1+Math.floor(Math.random()*6)))}>Rolar 6 dados</button>
      <button onClick={()=>dialog.current?.showModal()}>Acervo</button>
    </div>
    <div className="dice" aria-live="polite">
      {dice.length>0 && <small>Rolagem local</small>}
      {dice.map((n,i)=><svg key={i} viewBox="0 0 32 32" role="img" aria-label={String(n)}>
        <rect width="32" height="32" rx="6" fill="#dfc692"/>
        <rect width="32" height="29" rx="6" fill="#fff1d4"/>
        {[...pips[n]].map(p=><circle key={p} cx={8+Number(p)%3*8} cy={7+Math.floor(Number(p)/3)*7.5} r="2.6" fill="#44251b"/>)}
      </svg>)}
    </div>
    <dialog ref={dialog} className="inventory">
      <button onClick={()=>dialog.current?.close()}>Fechar</button>
      <Portraits/>
      <small>Inventário físico · manual p. 4</small>
      <h2>{Object.keys(files).length} de {cards.length} imagens</h2>
      <p>71 equipamentos e 54 cartas de zumbis. Selecione arquivos JPG, PNG ou WebP com os códigos abaixo, como E01.jpg ou Z01.png. As imagens ficam só nesta aba até recarregar. Clique na miniatura para ampliar.</p>
      <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e=>load(e.target.files)}/>
      <p role="status">{message}</p>
      <ul>{cards.map(({id,name})=><li key={id}><strong>{id}</strong> {name} {files[id]&&<Scan file={files[id]} id={id}/>}</li>)}</ul>
    </dialog>
  </div>
}
