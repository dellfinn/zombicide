export type TokenKind='door'|'objective'|'interaction'|'entry'|'exit'|'noise'|'danger'|'resource'|'special'|'firstPlayer'

type BaseToken={
  id:string
  position:[number,number,number]
  rotation?:number
  scale?:number
  quantity?:number
  visible?:boolean
  interactive?:boolean
  label?:string
  image?:string
}
export type Token=BaseToken & (
  {kind:'door';state:'open'|'closed'} |
  {kind:Exclude<TokenKind,'door'>;state?:'active'|'inactive'|'complete'}
)
export interface TokenIntent {id:string;kind:TokenKind}
export function intentOf(token:Token,delta:number):TokenIntent|null {
  if(token.visible===false || !token.interactive || delta>5)return null
  return {id:token.id,kind:token.kind}
}
