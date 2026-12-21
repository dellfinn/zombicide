/* oxlint-disable max-lines-per-function -- Validação estrutural completa de definições de missão e quests oficiais */
import { findShortestPath, getZone } from "../navigation/index.ts";
import type { MissionDefinition, MissionValidationResult, QuestGoalRequirement } from "./types.ts";

function validateQuestRequirement(
  definition: MissionDefinition,
  req: QuestGoalRequirement,
  objectiveIds: ReadonlySet<string>,
  issues: string[],
): void {
  switch (req.kind) {
    case "take_all_objectives":
      if (objectiveIds.size === 0) {
        issues.push(
          'Objetivo "take_all_objectives" exige ao menos um token de objetivo configurado.',
        );
      }
      break;
    case "take_specific_objective":
      if (!objectiveIds.has(req.objectiveId)) {
        issues.push(`Objetivo específico "${req.objectiveId}" não existe em objectiveTokens.`);
      }
      break;
    case "take_vault_artifacts": {
      const totalArtifacts = (definition.vaults ?? []).reduce(
        (sum, v) => sum + v.initialArtifacts.length,
        0,
      );
      if (req.count < 1 || totalArtifacts < req.count) {
        issues.push(
          `Objetivo exige ${req.count} artefato(s) de Vault, mas apenas ${totalArtifacts} existem configurados.`,
        );
      }
      break;
    }
    case "kill_enemy_type":
      if (!Number.isInteger(req.count) || req.count < 1) {
        issues.push(`Quantidade inválida para eliminação de "${req.enemyType}": ${req.count}.`);
      }
      break;
    case "reach_danger_level":
      if (req.minXp !== undefined && (!Number.isInteger(req.minXp) || req.minXp < 1)) {
        issues.push(`XP mínimo inválido para nível de perigo: ${req.minXp}.`);
      }
      break;
    case "gather_food_cards":
      if (Object.keys(req.requiredCards).length === 0) {
        issues.push('Objetivo "gather_food_cards" exige ao menos uma carta de comida.');
      }
      break;
    case "all_survivors_in_zone_end_phase":
      if (!getZone(definition.graph, req.zoneId)) {
        issues.push(`Zona de objetivo final "${req.zoneId}" não existe no grafo.`);
      }
      break;
    case "all_survivors_escape":
      if (!getZone(definition.graph, req.exitZoneId)) {
        issues.push(`Zona de saída "${req.exitZoneId}" não existe no grafo.`);
      }
      break;
    case "consolidate_all_spawns_in_zone":
    case "trigger_dragon_fire_in_zone":
      if (!getZone(definition.graph, req.targetZoneId)) {
        issues.push(`Zona alvo "${req.targetZoneId}" não existe no grafo.`);
      }
      break;
  }
}

export function validateMissionDefinition(definition: MissionDefinition): MissionValidationResult {
  const issues: string[] = [];

  if (!definition.id.trim()) {
    issues.push("ID da missão não pode ser vazio.");
  }

  if (!getZone(definition.graph, definition.startZoneId)) {
    issues.push(`Zona inicial "${definition.startZoneId}" não existe no grafo.`);
  }

  const seenLit = new Set<string>();
  for (const zoneId of definition.initialLitZones) {
    if (!getZone(definition.graph, zoneId)) {
      issues.push(`Zona iluminada inicial "${zoneId}" não existe no grafo.`);
    }
    if (seenLit.has(zoneId)) {
      issues.push(`Zona iluminada inicial duplicada: "${zoneId}".`);
    }
    seenLit.add(zoneId);
  }

  for (const [resource, amount] of Object.entries(definition.initialResources)) {
    if (!Number.isInteger(amount) || amount < 0) {
      issues.push(`Recurso inicial inválido "${resource}": ${amount}.`);
    }
  }

  if (
    definition.necromancerEscapeSpawnLimit !== undefined &&
    (!Number.isInteger(definition.necromancerEscapeSpawnLimit) ||
      definition.necromancerEscapeSpawnLimit < 1)
  ) {
    issues.push(
      `Limite de Spawn Tokens para fuga de Necromante inválido: ${definition.necromancerEscapeSpawnLimit}.`,
    );
  }

  const objectiveIds = new Set<string>();
  for (const token of definition.objectiveTokens ?? []) {
    if (objectiveIds.has(token.id)) {
      issues.push(`Token de objetivo duplicado: "${token.id}".`);
    }
    objectiveIds.add(token.id);
    if (!getZone(definition.graph, token.zoneId)) {
      issues.push(`Zona "${token.zoneId}" do token de objetivo "${token.id}" não existe no grafo.`);
    } else if (getZone(definition.graph, definition.startZoneId)) {
      const path = findShortestPath(definition.graph, definition.startZoneId, token.zoneId, {
        allowClosedDoors: true,
        allowLockedDoors: true,
      });
      if (!path.reachable) {
        issues.push(
          `Token de objetivo "${token.id}" na zona "${token.zoneId}" é inacessível a partir de "${definition.startZoneId}".`,
        );
      }
    }
  }

  const vaultIds = new Set<string>();
  for (const vault of definition.vaults ?? []) {
    if (vaultIds.has(vault.id)) {
      issues.push(`Vault duplicado: "${vault.id}".`);
    }
    vaultIds.add(vault.id);
    const vaultZone = getZone(definition.graph, vault.zoneId);
    if (!vaultZone) {
      issues.push(`Zona do Vault "${vault.id}" ("${vault.zoneId}") não existe no grafo.`);
    } else if (vaultZone.category !== "vault") {
      issues.push(`Zona do Vault "${vault.id}" ("${vault.zoneId}") deve ter category="vault".`);
    }
    if (vault.linkedBoardZones.length === 0) {
      issues.push(`Vault "${vault.id}" deve conectar ao menos uma zona do tabuleiro.`);
    }
    for (const linked of vault.linkedBoardZones) {
      if (!getZone(definition.graph, linked)) {
        issues.push(`Zona conectada "${linked}" do Vault "${vault.id}" não existe no grafo.`);
      }
    }
    if (vault.doorIds.length === 0) {
      issues.push(`Vault "${vault.id}" deve possuir ao menos uma porta de Vault.`);
    }
  }

  const coloredDoorIds = new Set<string>();
  for (const door of definition.coloredDoors ?? []) {
    if (coloredDoorIds.has(door.doorId)) {
      issues.push(`Porta colorida duplicada: "${door.doorId}".`);
    }
    coloredDoorIds.add(door.doorId);
    if (!getZone(definition.graph, door.zones[0]) || !getZone(definition.graph, door.zones[1])) {
      issues.push(`Porta colorida "${door.doorId}" referencia zona inexistente no grafo.`);
    }
  }

  for (const spawn of definition.coloredSpawnZones ?? []) {
    if (!getZone(definition.graph, spawn.zoneId)) {
      issues.push(`Spawn Zone colorida "${spawn.zoneId}" não existe no grafo.`);
    }
  }

  const official = definition.officialQuest;
  if (official) {
    if (official.requirements.length === 0) {
      issues.push(
        `Quest oficial ${official.questNumber} precisa de ao menos um requisito de vitória.`,
      );
    }
    for (const req of official.requirements) {
      validateQuestRequirement(definition, req, objectiveIds, issues);
    }
    if (official.finalRequirement) {
      validateQuestRequirement(definition, official.finalRequirement, objectiveIds, issues);
    }
    return {
      valid: issues.length === 0,
      issues,
    };
  }

  const obj = definition.objective;
  if (obj.kind === "beacon_and_exit") {
    if (!getZone(definition.graph, obj.beaconZoneId)) {
      issues.push(`Zona do farol "${obj.beaconZoneId}" não existe no grafo.`);
    }
    if (!getZone(definition.graph, obj.exitZoneId)) {
      issues.push(`Zona de saída "${obj.exitZoneId}" não existe no grafo.`);
    }
    const pathToBeacon = findShortestPath(
      definition.graph,
      definition.startZoneId,
      obj.beaconZoneId,
      { allowClosedDoors: true },
    );
    if (!pathToBeacon.reachable) {
      issues.push(
        `Sem caminho entre início "${definition.startZoneId}" e farol "${obj.beaconZoneId}".`,
      );
    }
    const pathToExit = findShortestPath(definition.graph, obj.beaconZoneId, obj.exitZoneId, {
      allowClosedDoors: true,
    });
    if (!pathToExit.reachable) {
      issues.push(`Sem caminho entre farol "${obj.beaconZoneId}" e saída "${obj.exitZoneId}".`);
    }
  } else if (obj.kind === "escort_cart") {
    if (!getZone(definition.graph, obj.originZoneId)) {
      issues.push(`Origem da carroça "${obj.originZoneId}" não existe no grafo.`);
    }
    if (!getZone(definition.graph, obj.destinationZoneId)) {
      issues.push(`Destino da carroça "${obj.destinationZoneId}" não existe no grafo.`);
    }
    if (obj.originZoneId === obj.destinationZoneId) {
      issues.push("Origem e destino da carroça devem ser zonas distintas.");
    }
    if (!seenLit.has(obj.originZoneId) || !seenLit.has(obj.destinationZoneId)) {
      issues.push(
        "Origem e destino da carroça devem ser pontos iluminados na configuração inicial.",
      );
    }
    const escortPath = findShortestPath(definition.graph, obj.originZoneId, obj.destinationZoneId, {
      allowClosedDoors: true,
    });
    if (!escortPath.reachable) {
      issues.push(
        `Sem caminho entre origem "${obj.originZoneId}" e destino "${obj.destinationZoneId}" da carroça.`,
      );
    }
  } else if (obj.kind === "hold_beacons") {
    const [b1, b2] = obj.beaconZoneIds;
    if (b1 === b2) {
      issues.push("Os dois faróis devem estar em zonas distintas.");
    }
    if (!Number.isInteger(obj.requiredRounds) || obj.requiredRounds < 1) {
      issues.push(`Número de rodadas exigido inválido: ${obj.requiredRounds}.`);
    }
    for (const beaconId of obj.beaconZoneIds) {
      if (!getZone(definition.graph, beaconId)) {
        issues.push(`Zona de farol "${beaconId}" não existe no grafo.`);
      } else {
        const p = findShortestPath(definition.graph, definition.startZoneId, beaconId, {
          allowClosedDoors: true,
        });
        if (!p.reachable) {
          issues.push(
            `Sem caminho entre início "${definition.startZoneId}" e farol "${beaconId}".`,
          );
        }
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}
