import type { WallSegmentUV } from "./tileArchitectureData.ts";
import {
  DOOR_OPENING_HALF_UV,
  FAITHFUL_WALLS_A,
  poly,
  splitGap,
} from "./tileArchitectureWallsA.ts";
import { FAITHFUL_WALLS_B } from "./tileArchitectureWallsB.ts";
import { FAITHFUL_WALLS_C } from "./tileArchitectureWallsC.ts";

export { DOOR_OPENING_HALF_UV, poly, splitGap };

export const FAITHFUL_WALLS_BY_FACE: Readonly<Record<string, readonly WallSegmentUV[]>> = {
  ...FAITHFUL_WALLS_A,
  ...FAITHFUL_WALLS_B,
  ...FAITHFUL_WALLS_C,
};
