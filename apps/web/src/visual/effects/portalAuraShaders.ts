import {
  AdditiveBlending,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  NormalBlending,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import { MeshBasicNodeMaterial, SpriteNodeMaterial } from "three/webgpu";
import {
  abs,
  atan,
  attribute,
  clamp,
  cos,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  mix,
  pow,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";
import { SPAWN_SEAL_TEXTURE_URL } from "./spawnSealConfig";

let cachedSealTexture: Texture | null = null;
let sealTexturePromise: Promise<Texture | null> | null = null;

export function getCachedSpawnSealTexture(): Texture | null {
  return cachedSealTexture;
}

export function loadSpawnSealTexture(): Promise<Texture | null> {
  if (cachedSealTexture) return Promise.resolve(cachedSealTexture);
  if (sealTexturePromise) return sealTexturePromise;

  sealTexturePromise = new Promise((resolve) => {
    const loader = new TextureLoader();
    loader.load(
      SPAWN_SEAL_TEXTURE_URL,
      (textureObj) => {
        textureObj.colorSpace = SRGBColorSpace;
        textureObj.minFilter = LinearMipmapLinearFilter;
        textureObj.magFilter = LinearFilter;
        textureObj.anisotropy = 8;
        textureObj.needsUpdate = true;
        cachedSealTexture = textureObj;
        resolve(textureObj);
      },
      undefined,
      () => {
        resolve(null);
      },
    );
  });
  return sealTexturePromise;
}

export interface PortalSealMaterialOptions {
  readonly sealMap: Texture | null;
  readonly active: boolean;
  readonly useNative: boolean;
  readonly sealTint: string;
  readonly glowColor: string;
}

export interface PortalSealMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly timeUniform: { value: number };
}

export function createPortalSealMaterial(
  options: PortalSealMaterialOptions,
): PortalSealMaterialHandles {
  const uTime = uniform(0);
  const uUseNative = uniform(options.useNative ? 1 : 0);
  const uSealTint = uniform(new Color(options.sealTint));
  const uGlowColor = uniform(new Color(options.glowColor));

  const vUv = uv();
  const p = vUv.mul(2.0).sub(1.0);
  const r = length(p);
  const a = atan(p.y, p.x);

  const breathe = sin(uTime.mul(2.1)).mul(0.1).add(0.9);
  const runeSweep = sin(a.mul(4.0).sub(uTime.mul(1.45)))
    .mul(0.12)
    .add(0.88);
  const ringBand = smoothstep(0.46, 0.62, r).mul(float(1.0).sub(smoothstep(0.84, 0.96, r)));
  const energy = mix(breathe, breathe.mul(runeSweep), ringBand.mul(0.85));
  const groundGlow = exp(r.mul(r).mul(-3.4)).mul(0.24).mul(breathe);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    blending: options.active ? AdditiveBlending : NormalBlending,
    fog: false,
  });

  if (options.sealMap) {
    const tex = texture(options.sealMap, vUv);
    const lum = max(tex.r, max(tex.g, tex.b));

    if (!options.active) {
      const alpha = tex.a.mul(0.38);
      material.colorNode = uSealTint.mul(lum.mul(0.55).add(0.45));
      material.opacityNode = alpha;
      material.maskNode = alpha.greaterThanEqual(float(0.01));
    } else {
      const recolored = uSealTint
        .mul(lum.mul(1.15))
        .add(vec3(pow(max(float(0.0), lum), 3.0).mul(0.42)));
      const sealCol = mix(recolored, tex.rgb.mul(1.24), uUseNative);
      const finalCol = sealCol.mul(energy).add(uGlowColor.mul(groundGlow));
      const alpha = clamp(max(tex.a, groundGlow.mul(1.6)), 0.0, 1.0);
      material.colorNode = finalCol;
      material.opacityNode = alpha;
      material.maskNode = alpha.greaterThanEqual(float(0.005));
    }
  } else {
    const ring1 = exp(abs(r.sub(0.66)).mul(-72.0));
    const ring2 = exp(abs(r.sub(0.54)).mul(-88.0));
    const fallbackLight = ring1.mul(0.9).add(ring2.mul(0.65)).add(groundGlow).mul(energy);

    if (!options.active) {
      material.colorNode = uSealTint.mul(0.4);
      material.opacityNode = fallbackLight.mul(0.3);
    } else {
      material.colorNode = uSealTint.mul(fallbackLight);
      material.opacityNode = clamp(fallbackLight, 0.0, 1.0);
    }
  }

  return { material, timeUniform: uTime };
}

type TslVec2Node =
  | ReturnType<typeof vec2>
  | ReturnType<typeof floor>
  | ReturnType<ReturnType<typeof vec2>["add"]>;

function hash2D(p: TslVec2Node) {
  return fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123));
}

function noise2D(p: TslVec2Node) {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(vec2(3.0, 3.0).sub(f.mul(2.0)));
  const a = hash2D(i);
  const b = hash2D(i.add(vec2(1.0, 0.0)));
  const c = hash2D(i.add(vec2(0.0, 1.0)));
  const d = hash2D(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

function rotateOctave(p: TslVec2Node) {
  const rx = p.x.mul(0.8).add(p.y.mul(0.6));
  const ry = p.x.mul(-0.6).add(p.y.mul(0.8));
  return vec2(rx, ry).mul(2.03).add(vec2(1.7, 9.2));
}

function fbm2D(p0: TslVec2Node) {
  const p1 = rotateOctave(p0);
  const p2 = rotateOctave(p1);
  const p3 = rotateOctave(p2);
  return noise2D(p0)
    .mul(0.52)
    .add(noise2D(p1).mul(0.26))
    .add(noise2D(p2).mul(0.13))
    .add(noise2D(p3).mul(0.065));
}

export interface PortalSmokeMaterialOptions {
  readonly phase: number;
  readonly smokeBaseColor: string;
  readonly smokeTipColor: string;
}

export interface PortalSmokeMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly timeUniform: { value: number };
}

export function createPortalSmokeMaterial(
  options: PortalSmokeMaterialOptions,
): PortalSmokeMaterialHandles {
  const uTime = uniform(0);
  const uPhase = uniform(options.phase);
  const uSmokeBase = uniform(new Color(options.smokeBaseColor));
  const uSmokeTip = uniform(new Color(options.smokeTipColor));

  const vUv = uv();
  const y = vUv.y;
  const x = vUv.x.sub(0.5);
  const drift = sin(uTime.mul(0.65).add(y.mul(3.2)).add(uPhase))
    .mul(0.075)
    .mul(y);
  const q = vec2(x.add(drift).mul(2.7), y.mul(2.4).sub(uTime.mul(0.32)).add(uPhase));
  const warp = vec2(fbm2D(q), fbm2D(q.add(vec2(3.4, 1.9))));
  const cloud = fbm2D(q.add(warp.mul(1.15)));

  const widthSpread = mix(float(7.2), float(3.1), y);
  const horizMask = exp(x.mul(x).negate().mul(widthSpread).mul(2.2));
  const vertMask = smoothstep(0.0, 0.16, y).mul(pow(max(float(0.0), float(1.0).sub(y)), 1.48));
  const density = smoothstep(0.24, 0.78, cloud).mul(horizMask).mul(vertMask);
  const col = mix(uSmokeBase, uSmokeTip, smoothstep(0.05, 0.78, y));
  const intensity = density.mul(0.62);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
  });
  material.colorNode = col.mul(intensity);
  material.opacityNode = intensity;
  material.maskNode = intensity.greaterThanEqual(float(0.004));

  return { material, timeUniform: uTime };
}

export interface PortalSparksMaterialOptions {
  readonly radiusMin: number;
  readonly radiusMax: number;
  readonly riseHeight: number;
  readonly scaleFactor: number;
  readonly sparkCoreColor: string;
  readonly sparkEdgeColor: string;
}

export interface PortalSparksMaterialHandles {
  readonly material: SpriteNodeMaterial;
  readonly timeUniform: { value: number };
}

export function createPortalSparksMaterial(
  options: PortalSparksMaterialOptions,
): PortalSparksMaterialHandles {
  const uTime = uniform(0);
  const uRadiusMin = uniform(options.radiusMin);
  const uRadiusMax = uniform(options.radiusMax);
  const uRiseHeight = uniform(options.riseHeight);
  const uScaleFactor = uniform(options.scaleFactor);
  const uSparkCore = uniform(new Color(options.sparkCoreColor));
  const uSparkEdge = uniform(new Color(options.sparkEdgeColor));

  const aSeed = attribute("aSeed", "vec3");
  const angle0 = aSeed.x;
  const phase0 = aSeed.y;
  const radialRatio = aSeed.z;

  const f = fract(phase0.add(uTime.mul(0.28)));
  const radius = mix(uRadiusMin, uRadiusMax, radialRatio).mul(float(1.0).sub(f.mul(0.25)));
  const angle = angle0.add(f.mul(2.4)).add(sin(uTime.mul(1.1).add(angle0)).mul(0.18));
  const sparkPos = vec3(
    cos(angle).mul(radius),
    float(0.06).add(f.mul(uRiseHeight)),
    sin(angle).mul(radius),
  );

  const twinkle = sin(uTime.mul(5.8).add(angle0.mul(7.0)))
    .mul(0.24)
    .add(0.76);
  const brightness = sin(f.mul(Math.PI)).mul(twinkle);
  const heat = float(1.0).sub(f);
  const sparkSize = float(0.028)
    .add(brightness.mul(0.048))
    .mul(max(float(0.75), uScaleFactor));

  const d = length(uv().sub(0.5)).mul(2.0);
  const radial = max(float(0.0), float(1.0).sub(d));
  const core = pow(radial, 2.2);
  const col = mix(uSparkEdge, uSparkCore, core.mul(float(0.45).add(heat.mul(0.55))));
  const alpha = radial.mul(brightness).mul(0.92);

  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  material.positionNode = sparkPos;
  material.scaleNode = sparkSize;
  material.colorNode = col.mul(alpha);
  material.opacityNode = alpha;
  material.maskNode = alpha.greaterThanEqual(float(0.01));

  return { material, timeUniform: uTime };
}
