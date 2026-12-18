import {findShortestPath,getAccessibleZones,getConnection,hasLineOfSight,type NavigationGraph} from '../../../../../packages/engine/navigation/index.ts'

export function zonePoint(id:string):[number,number,number]|null {
  if(!/^z[0-8]$/.test(id))return null
  const i=Number(id[1])
  return [(i%3-1)*4,.025,(Math.floor(i/3)-1)*4]
}

export function inspectZone(graph:NavigationGraph,from:string,to:string){
  const connection=getConnection(graph,from,to)
  const cost=getAccessibleZones(graph,from).includes(to)?connection?.cost??null:null
  const {path}=findShortestPath(graph,from,to)
  return {cost,path,visible:hasLineOfSight(graph,from,to),obstacle:connection?.passage==='blocked'||!!connection?.doorId}
}
