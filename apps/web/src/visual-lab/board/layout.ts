export type TilePlacement = {x:number;z:number;rotation?:number}
export type Tile = TilePlacement & {id:string;texture?:string}

export function quarterTurns(degrees=0){
  if(!Number.isInteger(degrees/90))throw new RangeError('Use múltiplos de 90°')
  return ((degrees/90)%4+4)%4
}

function rotate(x:number,z:number,degrees=0):[number,number]{
  for(let i=quarterTurns(degrees);i>0;i--) [x,z]=[-z,x]
  return [x,z]
}

export function tileToWorld(tile:TilePlacement,u:number,v:number):[number,number]{
  const [x,z]=rotate(u,v,tile.rotation)
  return [tile.x+x,tile.z+z]
}
export function worldToTile(tile:TilePlacement,x:number,z:number){
  return rotate(x-tile.x,z-tile.z,-(tile.rotation??0))
}
export function faceSize(size:number,width:number,height:number):[number,number]{
  const side=Math.max(width,height)
  return [size*width/side,size*height/side]
}
