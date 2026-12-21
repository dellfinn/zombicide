import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  TILE_DEFINITIONS,
  createPlayableMatch,
  type ScenarioNumber,
} from "../../../../packages/engine/scenarios/index.ts";
import { projectBoardView, projectCharacterSheet } from "../../../../packages/engine/view/index.ts";
import { buildBoardZonesWorldBounds, computeBoardBounds } from "../visual/board/coordinates.ts";
import { createBoardTilesFromPlacements } from "../visual/board/fixtures.ts";

describe("Regressão: bootstrap da Mesa 3D nos cenários 0..10", () => {
  it("inicializa todos os cenários com personagens válidos do catálogo sem exceção", () => {
    const participants = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map((char, idx) => ({
      playerId: `p${idx + 1}`,
      characterId: char.id,
      displayName: char.name,
    }));

    const scenarioNumbers: readonly ScenarioNumber[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (const scenarioId of scenarioNumbers) {
      const match = createPlayableMatch({
        scenarioId,
        seed: 2026 + scenarioId * 97,
        participants,
      });

      const tiles = createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        {},
        { tileSize: 5 },
      );
      assert.ok(tiles.length >= 2, `Cenário ${scenarioId} deve ter pelo menos 2 tiles`);

      const bounds = computeBoardBounds(tiles, 5, 0.16);
      assert.ok(bounds.width > 0 && bounds.depth > 0);

      const zoneBounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: 5,
        tileThickness: 0.16,
      });
      assert.ok(Object.keys(zoneBounds).length > 0);

      const activeCharId = match.participants[0].characterId;
      const boardView = projectBoardView({
        navigation: match.navigation,
        activeEntityId: activeCharId,
        selectedZoneId: null,
        mission: match.mission,
        enemies: match.enemies,
      });
      assert.ok(boardView.accessibleDestinationIds.length > 0);

      for (const participant of match.participants) {
        const sheet = projectCharacterSheet({
          definition: match.characterDefinitions[participant.characterId],
          state: match.characters[participant.characterId],
          inventory: match.inventories[participant.characterId],
          itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
          activePlayerId: match.activePlayerId,
        });
        assert.equal(sheet.characterId, participant.characterId);
      }
    }
  });
});
