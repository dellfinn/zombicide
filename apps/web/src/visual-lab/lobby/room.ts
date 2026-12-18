export function roomCode(value:string) {
  const code=value.trim().toLowerCase()
  return /^[a-z0-9-]{3,32}$/.test(code)?code:null
}

export function newRoom(){
  return Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('')
}

export function inviteUrl(base:string,room:string){
  const code=roomCode(room)
  if(!code) throw new Error('Código de sala inválido')
  const url=new URL(base)
  url.search=new URLSearchParams({sala:code,mesa:'3d'}).toString()
  url.hash=''
  return url.href
}
