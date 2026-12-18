export function fitZoom(w:number,h:number,width:number,depth:number){
  return Math.max(0.001,0.9*Math.min(w/width,h/depth))
}
