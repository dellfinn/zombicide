import type { Board } from './board.types.ts'

export interface BoardValidationResult {
  readonly valid: boolean
  readonly errors: readonly string[]
}

const VALID_ROTATIONS = new Set([0, 90, 180, 270])

export function validateBoard(board: Board): BoardValidationResult {
  const errors: string[] = []

  if (!board.id.trim()) {
    errors.push('O tabuleiro precisa de um identificador válido.')
  }

  const tileIds = new Set<string>()
  for (const tile of board.tiles) {
    if (!tile.id.trim()) {
      errors.push('Peça sem identificador.')
      continue
    }
    if (tileIds.has(tile.id)) {
      errors.push(`Peça duplicada: ${tile.id}`)
    }
    tileIds.add(tile.id)

    if (!VALID_ROTATIONS.has(tile.rotation)) {
      errors.push(`Rotação inválida na peça ${tile.id}: ${String(tile.rotation)}`)
    }
  }

  const zoneIds = new Set<string>()
  const entityZones = new Map<string, string>()

  for (const zone of board.zones) {
    if (!zone.id.trim()) {
      errors.push('Zona sem identificador.')
      continue
    }
    if (zoneIds.has(zone.id)) {
      errors.push(`Zona duplicada: ${zone.id}`)
    }
    zoneIds.add(zone.id)

    if (!tileIds.has(zone.tileId)) {
      errors.push(`Zona ${zone.id} referencia peça inexistente: ${zone.tileId}`)
    }

    const seenInZone = new Set<string>()
    for (const entityId of zone.occupants) {
      if (seenInZone.has(entityId)) {
        errors.push(`Ocupante ${entityId} duplicado na zona ${zone.id}`)
      }
      seenInZone.add(entityId)

      const existingZone = entityZones.get(entityId)
      if (existingZone && existingZone !== zone.id) {
        errors.push(
          `Ocupante ${entityId} presente em múltiplas zonas: ${existingZone} e ${zone.id}`,
        )
      }
      entityZones.set(entityId, zone.id)
    }
  }

  for (const tile of board.tiles) {
    for (const zoneId of tile.zoneIds) {
      if (!zoneIds.has(zoneId)) {
        errors.push(`Peça ${tile.id} lista zona inexistente: ${zoneId}`)
      }
    }
    for (const connector of tile.connectors) {
      if (!zoneIds.has(connector.zoneId)) {
        errors.push(
          `Conector ${connector.id} da peça ${tile.id} referencia zona inexistente: ${connector.zoneId}`,
        )
      }
    }
  }

  const obstacleById = new Map<string, (typeof board.obstacles)[number]>()
  for (const obstacle of board.obstacles) {
    if (!obstacle.id.trim()) {
      errors.push('Obstáculo sem identificador.')
      continue
    }
    if (obstacleById.has(obstacle.id)) {
      errors.push(`Obstáculo duplicado: ${obstacle.id}`)
    }
    obstacleById.set(obstacle.id, obstacle)
  }

  const connectionIds = new Set<string>()
  for (const connection of board.connections) {
    if (!connection.id.trim()) {
      errors.push('Conexão sem identificador.')
      continue
    }
    if (connectionIds.has(connection.id)) {
      errors.push(`Conexão duplicada: ${connection.id}`)
    }
    connectionIds.add(connection.id)

    if (!zoneIds.has(connection.from)) {
      errors.push(
        `Conexão ${connection.id} referencia zona de origem inexistente: ${connection.from}`,
      )
    }
    if (!zoneIds.has(connection.to)) {
      errors.push(
        `Conexão ${connection.id} referencia zona de destino inexistente: ${connection.to}`,
      )
    }
    if (connection.from === connection.to) {
      errors.push(`Conexão ${connection.id} liga a zona ${connection.from} a ela mesma.`)
    }

    if (connection.obstacleId) {
      const obstacle = obstacleById.get(connection.obstacleId)
      if (!obstacle) {
        errors.push(
          `Conexão ${connection.id} referencia obstáculo inexistente: ${connection.obstacleId}`,
        )
      } else if (obstacle.connectionId !== connection.id) {
        errors.push(
          `Obstáculo ${obstacle.id} aponta para conexão ${obstacle.connectionId}, esperado ${connection.id}`,
        )
      }
    }
  }

  for (const obstacle of board.obstacles) {
    if (!connectionIds.has(obstacle.connectionId)) {
      errors.push(
        `Obstáculo ${obstacle.id} referencia conexão inexistente: ${obstacle.connectionId}`,
      )
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

export function assertValidBoard(board: Board): void {
  const result = validateBoard(board)
  if (!result.valid) {
    throw new Error(`Tabuleiro inválido: ${result.errors.join(' | ')}`)
  }
}
