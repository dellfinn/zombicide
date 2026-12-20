---
name: zombicide-char-05-rig-and-sockets
description: Stage 6 of the Zombicide 3D character pipeline. Binds the character mesh to the canonical archetype skeleton from archetypes.json, validates max 4 skin weights per vertex, verifies attachment sockets (RightHand, LeftHand, Head, Spine2), and runs stress-pose visual inspection across 5-to-20 iterations.
---

# Stage 6: Rigging, Weight Painting & Equipment Sockets

## Objectives

1. **Canonical Skeleton Binding:** use the exact bone hierarchy defined in `tools/blender-characters/archetypes.json` for the character's archetype (`humanoid_hero`, `humanoid_zombie`, `humanoid_brute`, or `winged_quad_arm`) in neutral A-pose so shared animation GLBs retarget directly by bone name in Three.js.
2. **Weight Painting Integrity:**
   - Limit skinning to **at most 4 bone influences per vertex** (`maxBoneInfluences <= 4`).
   - Ensure rigid armor plates, buckles, and helmets deform cleanly without rubbery stretching or torso clipping.
3. **Attachment Sockets:** verify exact bone names (`RightHand`, `LeftHand`, `Head`, `Spine2`) and local orientation so Three.js equipment (`apps/web/src/visual/equipment/`) snaps to the weapon handle without floating or piercing the forearm.

## Stress-Pose Verification Gate (5–20 Iterations)

1. Test extreme poses before authoring final clips:
   - Arms raised overhead (checks shoulder/armpit pinching)
   - Deep squat / crouch (checks hip/knee/loincloth clipping)
   - Weapon swing / lunge (checks wrist/socket alignment)
2. Render each stress pose from Front and 3/4 angles and check `collect_mesh_and_rig_telemetry` (`boneCount`, `maxBoneInfluences`, required sockets).
3. Iterate **5 to 20 times** refining weight maps if any limb pinches, detaches, or explodes the bounding box.
