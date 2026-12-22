import * as THREE from "three";
import { bloom } from "three/examples/jsm/tsl/display/BloomNode.js";
import { denoise } from "three/examples/jsm/tsl/display/DenoiseNode.js";
import { ao } from "three/examples/jsm/tsl/display/GTAONode.js";
import {
  dot,
  float,
  fract,
  length,
  max,
  mrt,
  normalView,
  oneMinus,
  output,
  pass,
  screenUV,
  sin,
  smoothstep,
  time,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import {
  MeshBasicNodeMaterial,
  PMREMGenerator,
  PostProcessing,
  type WebGPURenderer,
} from "three/webgpu";
import type { GraphicsQuality } from "../../gameSettings.ts";

export interface ResolveTslPostConfigOptions {
  readonly quality: GraphicsQuality;
  readonly enableAO: boolean;
  readonly enableBloom: boolean;
  readonly enableFilmGrain: boolean;
}

export interface TslPostConfig {
  readonly enabled: boolean;
  readonly enableAO: boolean;
  readonly aoResolutionScale: number;
  readonly aoRadius: number;
  readonly aoSamples: number;
  readonly aoScale: number;
  readonly aoDistanceFallOff: number;
  readonly aoDenoiseRadius: number;
  readonly aoDenoiseLumaPhi: number;
  readonly aoDenoiseDepthPhi: number;
  readonly aoDenoiseNormalPhi: number;
  readonly enableBloom: boolean;
  readonly bloomThreshold: number;
  readonly bloomStrength: number;
  readonly bloomRadius: number;
  readonly bloomSmoothWidth: number;
  readonly enableVignette: boolean;
  readonly vignetteOffset: number;
  readonly vignetteDarkness: number;
  readonly enableFilmGrain: boolean;
  readonly filmGrainOpacity: number;
}

export interface ProceduralEnvPanelSpec {
  readonly name: string;
  readonly color: string;
  readonly intensity: number;
  readonly position: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
  readonly target?: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}

export const TSL_POST_CALIBRATION = {
  aoResolutionScale: 0.5,
  aoRadius: 0.34,
  aoSamples: 12,
  aoScale: 1.0,
  aoDistanceFallOff: 0.9,
  aoDenoiseRadius: 4,
  aoDenoiseLumaPhi: 4,
  aoDenoiseDepthPhi: 3.5,
  aoDenoiseNormalPhi: 4,
  bloomThreshold: 1.15,
  bloomStrength: 0.48,
  bloomRadius: 0.52,
  bloomSmoothWidth: 0.24,
  vignetteOffset: 0.28,
  vignetteDarkness: 0.34,
  filmGrainOpacity: 0.016,
} as const;

export const PROCEDURAL_ENV_PANELS: readonly ProceduralEnvPanelSpec[] = [
  {
    name: "top-sky-bounce",
    color: "#728eb2",
    intensity: 0.68,
    position: [0, 12, 0],
    rotation: [Math.PI / 2, 0, 0],
    scale: [18, 18, 1],
  },
  {
    name: "cool-moon-key",
    color: "#94baf0",
    intensity: 1.25,
    position: [-12, 6, -10],
    target: [0, 0, 0],
    scale: [12, 6, 1],
  },
  {
    name: "warm-torch-rim",
    color: "#d9823b",
    intensity: 0.55,
    position: [11, 3.5, 10],
    target: [0, 0, 0],
    scale: [10, 5, 1],
  },
  {
    name: "ground-bounce",
    color: "#2c241e",
    intensity: 0.22,
    position: [0, -6, 0],
    rotation: [-Math.PI / 2, 0, 0],
    scale: [22, 22, 1],
  },
] as const;

/**
 * Resolves exact TSL post-processing parameters matching the dark-fantasy visual calibration
 * across quality tiers (`high`, `medium`, `low`) and feature toggles.
 */
export function resolveTslPostConfig(options: ResolveTslPostConfigOptions): TslPostConfig {
  if (options.quality === "low") {
    return {
      enabled: false,
      enableAO: false,
      aoResolutionScale: TSL_POST_CALIBRATION.aoResolutionScale,
      aoRadius: TSL_POST_CALIBRATION.aoRadius,
      aoSamples: TSL_POST_CALIBRATION.aoSamples,
      aoScale: TSL_POST_CALIBRATION.aoScale,
      aoDistanceFallOff: TSL_POST_CALIBRATION.aoDistanceFallOff,
      aoDenoiseRadius: TSL_POST_CALIBRATION.aoDenoiseRadius,
      aoDenoiseLumaPhi: TSL_POST_CALIBRATION.aoDenoiseLumaPhi,
      aoDenoiseDepthPhi: TSL_POST_CALIBRATION.aoDenoiseDepthPhi,
      aoDenoiseNormalPhi: TSL_POST_CALIBRATION.aoDenoiseNormalPhi,
      enableBloom: false,
      bloomThreshold: TSL_POST_CALIBRATION.bloomThreshold,
      bloomStrength: TSL_POST_CALIBRATION.bloomStrength,
      bloomRadius: TSL_POST_CALIBRATION.bloomRadius,
      bloomSmoothWidth: TSL_POST_CALIBRATION.bloomSmoothWidth,
      enableVignette: false,
      vignetteOffset: TSL_POST_CALIBRATION.vignetteOffset,
      vignetteDarkness: TSL_POST_CALIBRATION.vignetteDarkness,
      enableFilmGrain: false,
      filmGrainOpacity: TSL_POST_CALIBRATION.filmGrainOpacity,
    };
  }

  const isHigh = options.quality === "high";
  return {
    enabled: true,
    enableAO: isHigh && options.enableAO,
    aoResolutionScale: TSL_POST_CALIBRATION.aoResolutionScale,
    aoRadius: TSL_POST_CALIBRATION.aoRadius,
    aoSamples: TSL_POST_CALIBRATION.aoSamples,
    aoScale: TSL_POST_CALIBRATION.aoScale,
    aoDistanceFallOff: TSL_POST_CALIBRATION.aoDistanceFallOff,
    aoDenoiseRadius: TSL_POST_CALIBRATION.aoDenoiseRadius,
    aoDenoiseLumaPhi: TSL_POST_CALIBRATION.aoDenoiseLumaPhi,
    aoDenoiseDepthPhi: TSL_POST_CALIBRATION.aoDenoiseDepthPhi,
    aoDenoiseNormalPhi: TSL_POST_CALIBRATION.aoDenoiseNormalPhi,
    enableBloom: options.enableBloom,
    bloomThreshold: TSL_POST_CALIBRATION.bloomThreshold,
    bloomStrength: TSL_POST_CALIBRATION.bloomStrength,
    bloomRadius: TSL_POST_CALIBRATION.bloomRadius,
    bloomSmoothWidth: TSL_POST_CALIBRATION.bloomSmoothWidth,
    enableVignette: true,
    vignetteOffset: TSL_POST_CALIBRATION.vignetteOffset,
    vignetteDarkness: TSL_POST_CALIBRATION.vignetteDarkness,
    enableFilmGrain: isHigh && options.enableFilmGrain,
    filmGrainOpacity: TSL_POST_CALIBRATION.filmGrainOpacity,
  };
}

export interface TslPostProcessingHandle {
  readonly postProcessing: PostProcessing;
  readonly dispose: () => void;
}

/**
 * Builds a native `THREE.PostProcessing` TSL graph (half-res denoised GTAO, selective Bloom,
 * smooth Vignette, multiplicative Film Grain, and automatic AgX + sRGB color transform).
 */
export function createTslPostProcessing(
  renderer: WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  config: TslPostConfig,
): TslPostProcessingHandle {
  const postProcessing = new PostProcessing(renderer);
  postProcessing.outputColorTransform = true;

  const scenePass = pass(scene, camera);

  let aoPass: ReturnType<typeof ao> | null = null;
  if (config.enableAO) {
    scenePass.setMRT(
      mrt({
        output,
        normal: normalView,
      }),
    );
  }

  const scenePassColor = scenePass.getTextureNode("output");
  let colorRgb = scenePassColor.rgb;

  if (config.enableAO) {
    const scenePassNormal = scenePass.getTextureNode("normal");
    const scenePassDepth = scenePass.getTextureNode("depth");
    aoPass = ao(scenePassDepth, scenePassNormal, camera);
    aoPass.resolutionScale = config.aoResolutionScale;
    aoPass.radius.value = config.aoRadius;
    aoPass.samples.value = config.aoSamples;
    aoPass.scale.value = config.aoScale;
    aoPass.distanceFallOff.value = config.aoDistanceFallOff;

    const denoisedAo = denoise(aoPass.getTextureNode(), scenePassDepth, scenePassNormal, camera);
    denoisedAo.radius.value = config.aoDenoiseRadius;
    denoisedAo.lumaPhi.value = config.aoDenoiseLumaPhi;
    denoisedAo.depthPhi.value = config.aoDenoiseDepthPhi;
    denoisedAo.normalPhi.value = config.aoDenoiseNormalPhi;
    colorRgb = colorRgb.mul(denoisedAo.rgb);
  }

  let bloomPass: ReturnType<typeof bloom> | null = null;
  if (config.enableBloom) {
    bloomPass = bloom(
      scenePassColor,
      config.bloomStrength,
      config.bloomRadius,
      config.bloomThreshold,
    );
    bloomPass.smoothWidth.value = config.bloomSmoothWidth;
    colorRgb = colorRgb.add(bloomPass.rgb);
  }

  if (config.enableVignette) {
    const centeredUv = screenUV.sub(vec2(0.5, 0.5));
    const radialDist = length(centeredUv);
    const vignetteEdgeLow = Math.min(config.vignetteOffset * 0.799, 0.79);
    const vignetteScale = config.vignetteDarkness + config.vignetteOffset;
    const vignetteMask = oneMinus(
      smoothstep(float(vignetteEdgeLow), float(0.8), radialDist.mul(float(vignetteScale))),
    );
    colorRgb = colorRgb.mul(vignetteMask);
  }

  if (config.enableFilmGrain && config.filmGrainOpacity > 0) {
    const timeJitter = vec2(fract(time.mul(0.37)), fract(time.mul(0.73)));
    const grainSeed = dot(screenUV.add(timeJitter), vec2(12.9898, 78.233));
    const grainNoise = fract(sin(grainSeed).mul(43758.5453));
    const grainFactor = float(1.0).add(grainNoise.sub(0.5).mul(float(config.filmGrainOpacity)));
    colorRgb = max(colorRgb.mul(grainFactor), vec3(0.0));
  }

  postProcessing.outputNode = vec4(colorRgb, scenePassColor.a);

  return {
    postProcessing,
    dispose: () => {
      bloomPass?.dispose();
      aoPass?.dispose();
      scenePass.dispose();
      postProcessing.dispose();
    },
  };
}

export interface ProceduralEnvironmentMapHandle {
  readonly envMap: THREE.Texture;
  readonly dispose: () => void;
}

function buildProceduralStudioScene(useNodeMaterial: boolean): {
  readonly envScene: THREE.Scene;
  readonly disposeTemp: () => void;
} {
  const envScene = new THREE.Scene();
  const geometry = new THREE.PlaneGeometry(1, 1);
  const materials: THREE.Material[] = [];

  for (const panel of PROCEDURAL_ENV_PANELS) {
    const panelColor = new THREE.Color(panel.color).multiplyScalar(panel.intensity);
    const material = useNodeMaterial
      ? new MeshBasicNodeMaterial({
          color: panelColor,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      : new THREE.MeshBasicMaterial({
          color: panelColor,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
    materials.push(material);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = panel.name;
    mesh.position.set(panel.position[0], panel.position[1], panel.position[2]);
    mesh.scale.set(panel.scale[0], panel.scale[1], panel.scale[2]);
    if (panel.rotation) {
      mesh.rotation.set(panel.rotation[0], panel.rotation[1], panel.rotation[2]);
    } else if (panel.target) {
      mesh.lookAt(panel.target[0], panel.target[1], panel.target[2]);
    }
    envScene.add(mesh);
  }

  return {
    envScene,
    disposeTemp: () => {
      geometry.dispose();
      for (const material of materials) {
        material.dispose();
      }
      envScene.clear();
    },
  };
}

/**
 * Generates a WebGPU-safe (and WebGL2-backend-safe) procedural PMREM environment map
 * from the four dark-fantasy emissive studio panels using `MeshBasicNodeMaterial`.
 */
export function createProceduralEnvironmentMap(
  renderer: WebGPURenderer,
): ProceduralEnvironmentMapHandle {
  const { envScene, disposeTemp } = buildProceduralStudioScene(true);
  const pmrem = new PMREMGenerator(renderer);

  try {
    const renderTarget = pmrem.fromScene(envScene, 0.04);
    const envMap = renderTarget.texture;
    return {
      envMap,
      dispose: () => {
        renderTarget.dispose();
      },
    };
  } finally {
    disposeTemp();
    pmrem.dispose();
  }
}

/**
 * Generates the same procedural PMREM environment map for a legacy `THREE.WebGLRenderer`
 * so isolated branches without `WebGPURenderer` keep identical IBL lighting without crashing.
 */
export function createLegacyWebGlEnvironmentMap(
  renderer: THREE.WebGLRenderer,
): ProceduralEnvironmentMapHandle {
  const { envScene, disposeTemp } = buildProceduralStudioScene(false);
  const pmrem = new THREE.PMREMGenerator(renderer);

  try {
    const renderTarget = pmrem.fromScene(envScene, 0.04);
    const envMap = renderTarget.texture;
    return {
      envMap,
      dispose: () => {
        renderTarget.dispose();
      },
    };
  } finally {
    disposeTemp();
    pmrem.dispose();
  }
}
