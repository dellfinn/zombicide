import * as THREE from "three";
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from "three/webgpu";
import {
  abs,
  attribute,
  cos,
  float,
  fract,
  length,
  max,
  min,
  mix,
  output,
  positionWorld,
  sin,
  smoothstep,
  step,
  texture3D,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { BoardBounds } from "../board";
import { REFERENCE_TILE_SIZE } from "../boardScale";

export const GROUND_SIZE = 180;
export const DUST_PARTICLE_COUNT = 165;
const GROUND_TILE_REPEAT = GROUND_SIZE / REFERENCE_TILE_SIZE;

export interface FogLayerSpec {
  readonly key: string;
  readonly y: number;
  readonly seed: number;
  readonly opacity: number;
}

/**
 * Single unified fog veil plane replacing 3 stacked full-screen planes
 * (66% fewer overdraw pixels and 3D noise texture fetches).
 */
export const FOG_LAYER_SPECS: readonly FogLayerSpec[] = [
  { key: "unified", y: 0.55, seed: 0.0, opacity: 0.62 },
] as const;

export function createNoiseField(): THREE.Data3DTexture {
  const data = new Uint8Array(64 ** 3);
  let seed = 761;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const tex = new THREE.Data3DTexture(data, 64, 64, 64);
  tex.format = THREE.RedFormat;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function configureFloorTexture(tex: THREE.Texture, isColor: boolean): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(GROUND_TILE_REPEAT, GROUND_TILE_REPEAT);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

function createFallbackTexture(isColor: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function loadFloorTexture(
  loader: THREE.TextureLoader,
  url: string,
  isColor: boolean,
  onLoad: () => void,
): THREE.Texture {
  if (typeof document === "undefined") {
    return configureFloorTexture(createFallbackTexture(isColor), isColor);
  }
  return configureFloorTexture(loader.load(url, onLoad), isColor);
}

export function createOutskirtsGroundMaterial(
  bounds: Pick<BoardBounds, "width" | "depth" | "center">,
  onLoad: () => void,
) {
  const env: { readonly BASE_URL?: string } | undefined = import.meta.env;
  const base = env?.BASE_URL ?? "/";
  const loader = new THREE.TextureLoader();
  const map = loadFloorTexture(
    loader,
    `${base}textures/floor/street_cobble_damp_albedo.webp`,
    true,
    onLoad,
  );
  const normalMap = loadFloorTexture(
    loader,
    `${base}textures/floor/street_cobble_damp_normal.webp`,
    false,
    onLoad,
  );
  const roughnessMap = loadFloorTexture(
    loader,
    `${base}textures/floor/street_cobble_damp_roughness.webp`,
    false,
    onLoad,
  );

  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const cx = bounds.center[0];
  const cz = bounds.center[2];

  const mat = new MeshStandardNodeMaterial({
    color: "#6b7582",
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap,
    roughness: 0.72,
    metalness: 0.08,
  });

  const boardCenterNode = vec2(cx, cz);
  const halfBoardNode = vec2(halfW, halfD);
  const horizonNode = vec3(0.008, 0.011, 0.016);

  const gRel = positionWorld.xz.sub(boardCenterNode);
  const gD = abs(gRel).sub(halfBoardNode);
  const gDist = length(max(gD, vec2(0.0, 0.0))).add(min(max(gD.x, gD.y), float(0.0)));
  const macro = float(0.84).add(
    sin(positionWorld.x.mul(0.21).add(sin(positionWorld.z.mul(0.17))))
      .mul(cos(positionWorld.z.mul(0.19).sub(cos(positionWorld.x.mul(0.13)))))
      .mul(0.16),
  );
  const stepDown = mix(float(1.0), float(0.76), smoothstep(0.0, 2.2, gDist));
  const vig = float(1.0).sub(smoothstep(5.5, 16.0, gDist));
  const shaded = mix(horizonNode, output.rgb.mul(macro).mul(stepDown), vig);
  mat.outputNode = vec4(shaded, output.a);

  return { mat, map, normalMap, roughnessMap };
}

export interface FogVeilMaterialHandle {
  readonly material: MeshBasicNodeMaterial;
  readonly uTime: { value: number };
  readonly setTime: (nextTime: number) => void;
}

export function createFogVeilMaterial(
  field: THREE.Data3DTexture,
  bounds: Pick<BoardBounds, "width" | "depth" | "center">,
  layerSeed: number,
  layerOpacity: number,
): FogVeilMaterialHandle {
  const uTime = uniform(0);
  const halfBoardNode = vec2(bounds.width / 2, bounds.depth / 2);
  const boardCenterNode = vec2(bounds.center[0], bounds.center[2]);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    alphaTest: 0.001,
  });

  const d = abs(positionWorld.xz.sub(boardCenterNode)).sub(halfBoardNode);
  const edge = max(d.x, d.y);
  const innerFade = smoothstep(-0.35, 0.75, edge);
  const outerFade = float(1.0).sub(smoothstep(7.5, 13.5, edge));
  const fade = innerFade.mul(outerFade);

  const driftLow = vec3(
    uTime.mul(0.0032 * (1.0 + layerSeed * 0.2)),
    float(layerSeed * 0.17),
    uTime.mul(0.0014),
  );
  const driftHigh = vec3(uTime.mul(-0.0046), float(0.31 + layerSeed * 0.11), uTime.mul(0.0027));

  const pLow = positionWorld.mul(0.029).add(driftLow);
  const pHigh = positionWorld.mul(0.058).add(driftHigh);
  const lowSample = texture3D(field, pLow).r;
  const highSample = texture3D(field, pHigh).r;
  const lowWisps = smoothstep(0.3, 0.82, lowSample);
  const highWisps = smoothstep(0.34, 0.84, highSample);
  const combined = lowWisps.mul(lowWisps).mul(0.64).add(highWisps.mul(highWisps).mul(0.36));

  material.colorNode = vec3(0.065, 0.098, 0.128);
  material.opacityNode = fade
    .mul(step(0.002, fade))
    .mul(layerOpacity)
    .mul(float(0.08).add(combined.mul(0.62)));

  return {
    material,
    uTime,
    setTime(nextTime: number) {
      uTime.value = nextTime;
    },
  };
}

export interface DustBillboardBatch {
  readonly mesh: THREE.InstancedMesh;
  readonly geometry: THREE.PlaneGeometry;
  readonly material: SpriteNodeMaterial;
  readonly uTime: { value: number };
  readonly setTime: (nextTime: number) => void;
}

export function createDustBillboardBatch(
  bounds: Pick<BoardBounds, "width" | "depth" | "center">,
): DustBillboardBatch {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const seeds = Float32Array.from(
    { length: 3 * DUST_PARTICLE_COUNT },
    (_, i) => (Math.sin(i * 147.22) * 45938.25) % 1,
  );
  geometry.setAttribute("aDustSeed", new THREE.InstancedBufferAttribute(seeds, 3));

  const uTime = uniform(0);
  const aDustSeed = attribute("aDustSeed", "vec3");
  const halfBoardExtent = vec2(bounds.width / 2 + 4.2, bounds.depth / 2 + 4.2);
  const boardCenterNode = vec2(bounds.center[0], bounds.center[2]);

  const t = fract(aDustSeed.y.add(uTime.mul(0.062)));
  const offset = aDustSeed.xz.mul(halfBoardExtent);
  const sway = vec2(
    sin(uTime.mul(0.52).add(aDustSeed.z.mul(23.0))).mul(0.26),
    cos(uTime.mul(0.44).add(aDustSeed.x.mul(19.0))).mul(0.18),
  );
  const xz = boardCenterNode.add(offset).add(sway);
  const pulse = float(0.52).add(sin(uTime.mul(2.1).add(aDustSeed.x.mul(31.0))).mul(0.36));
  const visibility = sin(t.mul(Math.PI)).mul(pulse);
  const emberMix = step(0.58, fract(aDustSeed.x.mul(19.7).add(aDustSeed.z.mul(7.3))));
  const radial = max(float(0.0), float(1.0).sub(length(uv().sub(0.5)).mul(2.0)));

  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  material.positionNode = vec3(xz.x, t.mul(2.15), xz.y);
  material.scaleNode = mix(float(0.052), float(0.088), emberMix).add(visibility.mul(0.048));
  material.colorNode = mix(vec3(0.48, 0.54, 0.6), vec3(1.0, 0.55, 0.2), emberMix);
  material.opacityNode = visibility.mul(radial).mul(mix(float(0.34), float(0.78), emberMix));

  const mesh = new THREE.InstancedMesh(geometry, material, DUST_PARTICLE_COUNT);
  mesh.name = "atmosphere-dust-embers";
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const identity = new THREE.Matrix4();
  for (let i = 0; i < DUST_PARTICLE_COUNT; i++) {
    mesh.setMatrixAt(i, identity);
  }
  mesh.instanceMatrix.needsUpdate = true;

  return {
    mesh,
    geometry,
    material,
    uTime,
    setTime(nextTime: number) {
      uTime.value = nextTime;
    },
  };
}

/** @deprecated Legacy GLSL reference retained only for backward compatibility with atmosphere-perf.test.ts; runtime uses TSL NodeMaterials. */
export const WORLD_VERTEX_SHADER = `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`;

/** @deprecated Legacy GLSL reference retained only for backward compatibility with atmosphere-perf.test.ts; runtime uses TSL NodeMaterials. */
export const VEIL_FRAGMENT_SHADER = `
  uniform highp sampler3D field;
  uniform float time;
  uniform vec2 halfBoard;
  uniform vec2 boardCenter;
  uniform float layerSeed;
  uniform float layerOpacity;
  varying vec3 world;
  void main() {
    vec2 d = abs(world.xz - boardCenter) - halfBoard;
    float edge = max(d.x, d.y);
    float innerFade = smoothstep(-0.35, 0.75, edge);
    float outerFade = 1.0 - smoothstep(7.5, 13.5, edge);
    float fade = innerFade * outerFade;
    if (fade < .002) discard;
    vec3 driftLow = vec3(.0032 * time * (1.0 + layerSeed * 0.2), layerSeed * 0.17, .0014 * time);
    vec3 driftHigh = vec3(-.0046 * time, 0.31 + layerSeed * 0.11, .0027 * time);
    vec3 pLow = world * .029 + driftLow;
    vec3 pHigh = world * .058 + driftHigh;
    float lowSample = texture(field, pLow).r;
    float highSample = texture(field, pHigh).r;
    float lowWisps = smoothstep(.30, .82, lowSample);
    float highWisps = smoothstep(.34, .84, highSample);
    float combined = lowWisps * lowWisps * .64 + highWisps * highWisps * .36;
    float alpha = fade * layerOpacity * (.08 + .62 * combined);
    gl_FragColor = vec4(.065, .098, .128, alpha);
  }`;

/** @deprecated Legacy GLSL reference retained only for backward compatibility with atmosphere-perf.test.ts; runtime uses TSL NodeMaterials. */
export const DUST_VERTEX_SHADER = `
  uniform vec2 halfBoard;
  uniform vec2 boardCenter;
  uniform float time;
  varying float visibility;
  varying float emberMix;
  void main() {
    float t = fract(position.y + time * .062);
    vec2 offset = position.xz * (halfBoard + vec2(4.2));
    vec2 xz = boardCenter + offset + vec2(
      .26 * sin(time * .52 + position.z * 23.),
      .18 * cos(time * .44 + position.x * 19.)
    );
    vec3 p = vec3(xz.x, t * 2.15, xz.y);
    float pulse = .52 + .36 * sin(time * 2.1 + position.x * 31.);
    visibility = sin(t * 3.14159) * pulse;
    emberMix = step(.58, fract(position.x * 19.7 + position.z * 7.3));
    gl_PointSize = mix(1.3, 2.2, emberMix) + visibility * 1.65;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`;

/** @deprecated Legacy GLSL reference retained only for backward compatibility with atmosphere-perf.test.ts; runtime uses TSL NodeMaterials. */
export const DUST_FRAGMENT_SHADER = `
  varying float visibility;
  varying float emberMix;
  void main() {
    float f = max(0., 1. - length(gl_PointCoord - .5) * 2.);
    vec3 ash = vec3(.48, .54, .60);
    vec3 ember = vec3(1.0, .55, .20);
    vec3 col = mix(ash, ember, emberMix);
    float alpha = visibility * f * mix(.34, .78, emberMix);
    gl_FragColor = vec4(col, alpha);
  }`;
