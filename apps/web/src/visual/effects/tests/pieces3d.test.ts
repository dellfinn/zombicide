import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CRYPT_LEFT_LEAF_OPEN_RAD,
  CRYPT_RIGHT_LEAF_OPEN_RAD,
  DIE_FACE_ROTATIONS,
  DOOR_LEAF_OPEN_RAD,
  getDieTargetRotation,
} from "../pieces3dConfig.ts";

describe("visual/effects 3D pieces, doors, crypts & dice", () => {
  it("mapeia individualmente as 6 faces do dado (1 a 6) com rotações distintas", () => {
    const signatures = new Set<string>();
    for (let face = 1; face <= 6; face += 1) {
      const rot = getDieTargetRotation(face);
      assert.deepEqual(rot, DIE_FACE_ROTATIONS[face]);
      signatures.add(rot.map((v) => v.toFixed(3)).join(","));
    }
    assert.equal(signatures.size, 6, "Cada face de 1 a 6 deve ter orientação única");
  });

  it("mantém os ângulos oficiais de dobradiça para porta e cripta", () => {
    assert.equal(DOOR_LEAF_OPEN_RAD, -1.59);
    assert.equal(CRYPT_LEFT_LEAF_OPEN_RAD, -1.9);
    assert.equal(CRYPT_RIGHT_LEAF_OPEN_RAD, 1.9);
  });
});
