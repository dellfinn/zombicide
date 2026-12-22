import * as THREE from "three";
import type { BoardBounds } from "../board";
import { REFERENCE_TILE_SIZE } from "../boardScale";

export const GROUND_SIZE = 180;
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

function patchOutskirtsGroundShader(
  mat: THREE.MeshStandardMaterial,
  bounds: Pick<BoardBounds, "width" | "depth" | "center">,
): void {
  const halfW = bounds.width / 2;
  const halfD = bounds.depth / 2;
  const cx = bounds.center[0];
  const cz = bounds.center[2];

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBoardCenter = { value: new THREE.Vector2(cx, cz) };
    shader.uniforms.uHalfBoard = { value: new THREE.Vector2(halfW, halfD) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundWorld;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec2 uBoardCenter;\nuniform vec2 uHalfBoard;\nvarying vec3 vGroundWorld;",
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
         vec2 _gRel = vGroundWorld.xz - uBoardCenter;
         vec2 _gD = abs(_gRel) - uHalfBoard;
         float _gDist = length(max(_gD, 0.0)) + min(max(_gD.x, _gD.y), 0.0);
         float _macro = 0.84 + 0.16 * sin(vGroundWorld.x * 0.21 + sin(vGroundWorld.z * 0.17))
                                    * cos(vGroundWorld.z * 0.19 - cos(vGroundWorld.x * 0.13));
         float _stepDown = mix(1.0, 0.76, smoothstep(0.0, 2.2, _gDist));
         float _vig = 1.0 - smoothstep(5.5, 16.0, _gDist);
         vec3 _horizon = vec3(0.008, 0.011, 0.016);
         gl_FragColor.rgb = mix(_horizon, gl_FragColor.rgb * _macro * _stepDown, _vig);`,
      );
  };
  mat.customProgramCacheKey = () => `outskirts-pbr-ground-${halfW.toFixed(1)}-${halfD.toFixed(1)}`;
}

export function createOutskirtsGroundMaterial(
  bounds: Pick<BoardBounds, "width" | "depth" | "center">,
  onLoad: () => void,
) {
  const base = import.meta.env.BASE_URL ?? "/";
  const loader = new THREE.TextureLoader();
  const map = configureFloorTexture(
    loader.load(`${base}textures/floor/street_cobble_damp_albedo.webp`, onLoad),
    true,
  );
  const normalMap = configureFloorTexture(
    loader.load(`${base}textures/floor/street_cobble_damp_normal.webp`, onLoad),
    false,
  );
  const roughnessMap = configureFloorTexture(
    loader.load(`${base}textures/floor/street_cobble_damp_roughness.webp`, onLoad),
    false,
  );

  const mat = new THREE.MeshStandardMaterial({
    color: "#6b7582",
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap,
    roughness: 0.72,
    metalness: 0.08,
  });
  patchOutskirtsGroundShader(mat, bounds);
  return { mat, map, normalMap, roughnessMap };
}

export const WORLD_VERTEX_SHADER = `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`;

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
