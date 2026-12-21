import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, ShaderMaterial, Shape } from "three";
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  type BoardTileData,
} from "../board";
import { useReducedMotion } from "./Atmosphere";
import { TILE_ARCHITECTURE, WALL_EDGE_INSET_UV, type ZoneRectUV } from "./tileArchitecture";

const vertex = `
  varying vec2 floorPos;
  void main() {
    floorPos = position.xy;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const shade = `
  uniform float darkness;
  uniform float time;
  varying vec2 floorPos;
  void main() {
    vec2 q = floorPos*4.;
    float wisp = .5+.5*sin(q.x+time*.25+sin(q.y*1.4-time*.17));
    float cloud = wisp*(.5+.5*cos(q.y*2.+sin(q.x*2.4)+time*.33));
    vec3 cool = mix(vec3(.004,.005,.009),vec3(.020,.028,.040),cloud*.72);
    gl_FragColor = vec4(cool,darkness*(.82+.08*wisp));
  }`;

function buildZoneShadowShape(rect: ZoneRectUV, tileSize: number): Shape {
  const inset = WALL_EDGE_INSET_UV;
  const u0 = Math.max(inset, rect.u0);
  const v0 = Math.max(inset, rect.v0);
  const u1 = Math.min(1 - inset, rect.u1);
  const v1 = Math.min(1 - inset, rect.v1);
  const x0 = (u0 - 0.5) * tileSize;
  const x1 = (u1 - 0.5) * tileSize;
  const y0 = (0.5 - v0) * tileSize;
  const y1 = (0.5 - v1) * tileSize;

  const s = new Shape();
  s.moveTo(x0, y0);
  s.lineTo(x1, y0);
  s.lineTo(x1, y1);
  s.lineTo(x0, y1);
  s.closePath();
  return s;
}

function useZoneShadowFade(dark: boolean, reduced: boolean) {
  const invalidate = useThree((state) => state.invalidate);
  const material = useRef<ShaderMaterial>(null);
  const amount = useRef(dark ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      amount.current = dark ? 1 : 0;
      if (material.current) material.current.uniforms.darkness.value = amount.current;
    }
    invalidate();
  }, [dark, reduced, invalidate]);

  useFrame(({ clock }, dt) => {
    if (!material.current) return;
    const goal = dark ? 1 : 0;
    if (reduced) {
      amount.current = goal;
    } else {
      amount.current = MathUtils.damp(amount.current, goal, 7, Math.min(dt, 0.1));
      if (Math.abs(amount.current - goal) < 0.008) amount.current = goal;
    }
    material.current.uniforms.darkness.value = amount.current;
    material.current.uniforms.time.value = reduced ? 0 : clock.elapsedTime;
    if (Math.abs(amount.current - goal) > 0.008) invalidate();
  });

  return material;
}

function ZoneShadow({
  rect,
  dark,
  reduced,
  tileSize,
}: {
  readonly rect: ZoneRectUV;
  readonly dark: boolean;
  readonly reduced: boolean;
  readonly tileSize: number;
}) {
  const shape = useMemo(() => buildZoneShadowShape(rect, tileSize), [rect, tileSize]);
  const [uniforms] = useState(() => ({ darkness: { value: dark ? 1 : 0 }, time: { value: 0 } }));
  const material = useZoneShadowFade(dark, reduced);

  return (
    <mesh
      position={[0, 0.012, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={-2}
      raycast={() => {}}
    >
      <shapeGeometry args={[shape]} />
      <shaderMaterial
        key={shade}
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={vertex}
        fragmentShader={shade}
      />
    </mesh>
  );
}

export function RoomShadows({
  tiles,
  dark,
  darkZones,
  tileSize = DEFAULT_TILE_SIZE,
}: {
  readonly tiles: readonly BoardTileData[];
  readonly dark: Set<string>;
  readonly darkZones?: Set<string>;
  readonly tileSize?: number;
}) {
  const reduced = useReducedMotion();
  const grid = computeBoardGridMetrics(tiles, tileSize);
  return (
    <group name="room-shadows">
      {tiles.map((tile) => {
        if (!Object.hasOwn(TILE_ARCHITECTURE, tile.face) || tile.isPartialReference === true)
          return null;
        const spec = TILE_ARCHITECTURE[tile.face];
        if (spec.buildingZones.length === 0) return null;
        const resolvedSize = tile.size ?? tile.dimension ?? grid.tileSize;
        return (
          <group
            key={tile.id}
            position={tileCoordToWorldCenter(tile.coord, grid)}
            rotation={[0, quarterTurnToRadians(tile.orientation), 0]}
          >
            {spec.buildingZones.map((quadrant) => {
              const zoneId = `${tile.id}:${quadrant}`;
              const isZoneDark = darkZones ? darkZones.has(zoneId) : dark.has(tile.id);
              return (
                <ZoneShadow
                  key={zoneId}
                  rect={spec.zoneRegions[quadrant]}
                  dark={isZoneDark}
                  reduced={reduced}
                  tileSize={resolvedSize}
                />
              );
            })}
          </group>
        );
      })}
    </group>
  );
}
