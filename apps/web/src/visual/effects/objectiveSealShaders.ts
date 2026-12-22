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
  exp,
  float,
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
  vec3,
} from "three/tsl";

export const cachedSealTextures = new Map<string, Texture>();
const sealTexturePromises = new Map<string, Promise<Texture | null>>();

export function resolvePublicAssetUrl(path: string): string {
  const rawBase =
    typeof import.meta.env?.BASE_URL === "string" && import.meta.env.BASE_URL !== ""
      ? import.meta.env.BASE_URL
      : "/";
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const cleanedPath = path.replace(/^\/+/, "");
  return `${normalizedBase}${cleanedPath}`;
}

export function loadObjectiveSealTexture(texturePath: string): Promise<Texture | null> {
  const resolvedUrl = resolvePublicAssetUrl(texturePath);
  const existing = cachedSealTextures.get(resolvedUrl);
  if (existing) return Promise.resolve(existing);

  const pending = sealTexturePromises.get(resolvedUrl);
  if (pending) return pending;

  const promise = new Promise<Texture | null>((resolve) => {
    const loader = new TextureLoader();
    loader.load(
      resolvedUrl,
      (textureObj) => {
        textureObj.colorSpace = SRGBColorSpace;
        textureObj.minFilter = LinearMipmapLinearFilter;
        textureObj.magFilter = LinearFilter;
        textureObj.anisotropy = 8;
        textureObj.needsUpdate = true;
        cachedSealTextures.set(resolvedUrl, textureObj);
        resolve(textureObj);
      },
      undefined,
      () => {
        resolve(null);
      },
    );
  });
  sealTexturePromises.set(resolvedUrl, promise);
  return promise;
}

export interface ObjectiveSealMaterialOptions {
  readonly sealMap: Texture | null;
  readonly active: boolean;
  readonly useNative: boolean;
  readonly highlighted: boolean;
  readonly sealTint: string;
  readonly glowColor: string;
}

export interface ObjectiveSealMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly timeUniform: { value: number };
  readonly highlightUniform: { value: number };
}

export function createObjectiveSealMaterial(
  options: ObjectiveSealMaterialOptions,
): ObjectiveSealMaterialHandles {
  const uTime = uniform(0);
  const uUseNative = uniform(options.useNative ? 1 : 0);
  const uHighlight = uniform(options.highlighted ? 1 : 0);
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
  const highlightBoost = float(1.0).add(uHighlight.mul(0.28));
  const energy = mix(breathe, breathe.mul(runeSweep), ringBand.mul(0.85)).mul(highlightBoost);
  const groundGlow = exp(r.mul(r).mul(-3.4))
    .mul(float(0.2).add(uHighlight.mul(0.14)))
    .mul(breathe);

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
      const alpha = tex.a.mul(0.36);
      material.colorNode = uSealTint.mul(lum.mul(0.55).add(0.45));
      material.opacityNode = alpha;
      material.maskNode = alpha.greaterThanEqual(float(0.01));
    } else {
      const recolored = uSealTint
        .mul(lum.mul(1.16))
        .add(vec3(pow(max(float(0.0), lum), 3.0).mul(0.42)));
      const sealCol = mix(recolored, tex.rgb.mul(1.18), uUseNative);
      const finalCol = sealCol.mul(energy).add(uGlowColor.mul(groundGlow));
      const alpha = clamp(max(tex.a, groundGlow.mul(1.45)), 0.0, 1.0);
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

  return { material, timeUniform: uTime, highlightUniform: uHighlight };
}

export interface ObjectiveSparksMaterialOptions {
  readonly radiusMin: number;
  readonly radiusMax: number;
  readonly riseHeight: number;
  readonly scaleFactor: number;
  readonly highlighted: boolean;
  readonly sparkCoreColor: string;
  readonly sparkEdgeColor: string;
}

export interface ObjectiveSparksMaterialHandles {
  readonly material: SpriteNodeMaterial;
  readonly timeUniform: { value: number };
  readonly highlightUniform: { value: number };
}

export function createObjectiveSparksMaterial(
  options: ObjectiveSparksMaterialOptions,
): ObjectiveSparksMaterialHandles {
  const uTime = uniform(0);
  const uRadiusMin = uniform(options.radiusMin);
  const uRadiusMax = uniform(options.radiusMax);
  const uRiseHeight = uniform(options.riseHeight);
  const uScaleFactor = uniform(options.scaleFactor);
  const uHighlight = uniform(options.highlighted ? 1 : 0);
  const uSparkCore = uniform(new Color(options.sparkCoreColor));
  const uSparkEdge = uniform(new Color(options.sparkEdgeColor));

  const aSeed = attribute("aSeed", "vec3");
  const angle0 = aSeed.x;
  const phase0 = aSeed.y;
  const radialRatio = aSeed.z;

  const speed = float(0.24).add(uHighlight.mul(0.08));
  const f = fract(phase0.add(uTime.mul(speed)));
  const radius = mix(uRadiusMin, uRadiusMax, radialRatio).mul(float(1.0).sub(f.mul(0.22)));
  const angle = angle0.add(f.mul(2.1)).add(sin(uTime.mul(1.05).add(angle0)).mul(0.16));
  const sparkPos = vec3(
    cos(angle).mul(radius),
    float(0.06).add(f.mul(uRiseHeight)),
    sin(angle).mul(radius),
  );

  const twinkle = sin(uTime.mul(5.2).add(angle0.mul(6.5)))
    .mul(0.26)
    .add(0.74);
  const brightness = sin(f.mul(Math.PI))
    .mul(twinkle)
    .mul(float(0.88).add(uHighlight.mul(0.24)));
  const heat = float(1.0).sub(f);
  const sparkSize = float(0.026)
    .add(brightness.mul(0.044))
    .mul(max(float(0.75), uScaleFactor));

  const d = length(uv().sub(0.5)).mul(2.0);
  const radial = max(float(0.0), float(1.0).sub(d));
  const core = pow(radial, 2.2);
  const col = mix(uSparkEdge, uSparkCore, core.mul(float(0.45).add(heat.mul(0.55))));
  const alpha = radial.mul(brightness).mul(0.88);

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

  return { material, timeUniform: uTime, highlightUniform: uHighlight };
}
