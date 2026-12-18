import { findShortestPath, getZone } from '../navigation/index.ts'
import type { MissionDefinition, MissionValidationResult } from './types.ts'

export function validateMissionDefinition(
  definition: MissionDefinition,
): MissionValidationResult {
  const issues: string[] = []

  if (!definition.id.trim()) {
    issues.push('ID da missão não pode ser vazio.')
  }

  if (!getZone(definition.graph, definition.startZoneId)) {
    issues.push(`Zona inicial "${definition.startZoneId}" não existe no grafo.`)
  }

  const seenLit = new Set<string>()
  for (const zoneId of definition.initialLitZones) {
    if (!getZone(definition.graph, zoneId)) {
      issues.push(`Zona iluminada inicial "${zoneId}" não existe no grafo.`)
    }
    if (seenLit.has(zoneId)) {
      issues.push(`Zona iluminada inicial duplicada: "${zoneId}".`)
    }
    seenLit.add(zoneId)
  }

  for (const [resource, amount] of Object.entries(definition.initialResources)) {
    if (!Number.isInteger(amount) || amount < 0) {
      issues.push(`Recurso inicial inválido "${resource}": ${amount}.`)
    }
  }

  const obj = definition.objective
  if (obj.kind === 'beacon_and_exit') {
    if (!getZone(definition.graph, obj.beaconZoneId)) {
      issues.push(`Zona do farol "${obj.beaconZoneId}" não existe no grafo.`)
    }
    if (!getZone(definition.graph, obj.exitZoneId)) {
      issues.push(`Zona de saída "${obj.exitZoneId}" não existe no grafo.`)
    }
    const pathToBeacon = findShortestPath(
      definition.graph,
      definition.startZoneId,
      obj.beaconZoneId,
      { allowClosedDoors: true },
    )
    if (!pathToBeacon.reachable) {
      issues.push(`Sem caminho entre início "${definition.startZoneId}" e farol "${obj.beaconZoneId}".`)
    }
    const pathToExit = findShortestPath(
      definition.graph,
      obj.beaconZoneId,
      obj.exitZoneId,
      { allowClosedDoors: true },
    )
    if (!pathToExit.reachable) {
      issues.push(`Sem caminho entre farol "${obj.beaconZoneId}" e saída "${obj.exitZoneId}".`)
    }
  } else if (obj.kind === 'escort_cart') {
    if (!getZone(definition.graph, obj.originZoneId)) {
      issues.push(`Origem da carroça "${obj.originZoneId}" não existe no grafo.`)
    }
    if (!getZone(definition.graph, obj.destinationZoneId)) {
      issues.push(`Destino da carroça "${obj.destinationZoneId}" não existe no grafo.`)
    }
    if (obj.originZoneId === obj.destinationZoneId) {
      issues.push('Origem e destino da carroça devem ser zonas distintas.')
    }
    if (!seenLit.has(obj.originZoneId) || !seenLit.has(obj.destinationZoneId)) {
      issues.push('Origem e destino da carroça devem ser pontos iluminados na configuração inicial.')
    }
    const escortPath = findShortestPath(
      definition.graph,
      obj.originZoneId,
      obj.destinationZoneId,
      { allowClosedDoors: true },
    )
    if (!escortPath.reachable) {
      issues.push(`Sem caminho entre origem "${obj.originZoneId}" e destino "${obj.destinationZoneId}" da carroça.`)
    }
  } else if (obj.kind === 'hold_beacons') {
    const [b1, b2] = obj.beaconZoneIds
    if (b1 === b2) {
      issues.push('Os dois faróis devem estar em zonas distintas.')
    }
    if (!Number.isInteger(obj.requiredRounds) || obj.requiredRounds < 1) {
      issues.push(`Número de rodadas exigido inválido: ${obj.requiredRounds}.`)
    }
    for (const beaconId of obj.beaconZoneIds) {
      if (!getZone(definition.graph, beaconId)) {
        issues.push(`Zona de farol "${beaconId}" não existe no grafo.`)
      } else {
        const p = findShortestPath(definition.graph, definition.startZoneId, beaconId, {
          allowClosedDoors: true,
        })
        if (!p.reachable) {
          issues.push(`Sem caminho entre início "${definition.startZoneId}" e farol "${beaconId}".`)
        }
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  }
}
