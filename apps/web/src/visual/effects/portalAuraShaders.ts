import {
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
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
      (texture) => {
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.anisotropy = 8;
        texture.needsUpdate = true;
        cachedSealTexture = texture;
        resolve(texture);
      },
      undefined,
      () => {
        resolve(null);
      },
    );
  });
  return sealTexturePromise;
}

export const PORTAL_QUAD_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const PORTAL_SEAL_FRAGMENT = `
  varying vec2 vUv;
  uniform float time;
  uniform sampler2D uSealMap;
  uniform float uHasMap;
  uniform float uActive;
  uniform float uUseNative;
  uniform vec3 uSealTint;
  uniform vec3 uGlowColor;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    float breathe = 0.90 + 0.10 * sin(time * 2.1);
    float runeSweep = 0.88 + 0.12 * sin(a * 4.0 - time * 1.45);
    float ringBand = smoothstep(0.46, 0.62, r) * (1.0 - smoothstep(0.84, 0.96, r));
    float energy = mix(breathe, breathe * runeSweep, ringBand * 0.85);
    float groundGlow = exp(-3.4 * r * r) * 0.24 * breathe;

    if (uHasMap > 0.5) {
      vec4 tex = texture2D(uSealMap, vUv);
      float lum = max(tex.r, max(tex.g, tex.b));
      if (uActive < 0.5) {
        float alpha = tex.a * 0.38;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uSealTint * (0.45 + 0.55 * lum), alpha);
        return;
      }
      vec3 recolored = uSealTint * (lum * 1.15) + vec3(pow(lum, 3.0) * 0.42);
      vec3 sealCol = mix(recolored, tex.rgb * 1.24, uUseNative);
      vec3 finalCol = sealCol * energy + uGlowColor * groundGlow;
      float alpha = clamp(max(tex.a, groundGlow * 1.6), 0.0, 1.0);
      if (alpha < 0.005) discard;
      gl_FragColor = vec4(finalCol, alpha);
      return;
    }

    float ring1 = exp(-72.0 * abs(r - 0.66));
    float ring2 = exp(-88.0 * abs(r - 0.54));
    float fallbackLight = (ring1 * 0.9 + ring2 * 0.65 + groundGlow) * energy;
    if (uActive < 0.5) {
      gl_FragColor = vec4(uSealTint * 0.4, fallbackLight * 0.3);
    } else {
      gl_FragColor = vec4(uSealTint * fallbackLight, clamp(fallbackLight, 0.0, 1.0));
    }
  }
`;

export const PORTAL_SMOKE_FRAGMENT = `
  varying vec2 vUv;
  uniform float time;
  uniform float uPhase;
  uniform vec3 uSmokeBase;
  uniform vec3 uSmokeTip;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float y = vUv.y;
    float x = vUv.x - 0.5;
    float drift = sin(time * 0.65 + y * 3.2 + uPhase) * 0.075 * y;
    vec2 q = vec2((x + drift) * 2.7, y * 2.4 - time * 0.32 + uPhase);
    vec2 warp = vec2(fbm(q + vec2(0.0, 0.0)), fbm(q + vec2(3.4, 1.9)));
    float cloud = fbm(q + warp * 1.15);
    float widthSpread = mix(7.2, 3.1, y);
    float horizMask = exp(-x * x * widthSpread * 2.2);
    float vertMask = smoothstep(0.0, 0.16, y) * pow(max(0.0, 1.0 - y), 1.48);
    float density = smoothstep(0.24, 0.78, cloud) * horizMask * vertMask;
    vec3 col = mix(uSmokeBase, uSmokeTip, smoothstep(0.05, 0.78, y));
    float intensity = density * 0.62;
    if (intensity < 0.004) discard;
    gl_FragColor = vec4(col * intensity, intensity);
  }
`;

export const PORTAL_SPARKS_VERTEX = `
  uniform float time;
  uniform float uRadiusMin;
  uniform float uRadiusMax;
  uniform float uRiseHeight;
  uniform float uScaleFactor;
  varying float vBrightness;
  varying float vHeat;

  void main() {
    float angle0 = position.x;
    float phase0 = position.y;
    float radialRatio = position.z;
    float f = fract(phase0 + time * 0.28);
    float radius = mix(uRadiusMin, uRadiusMax, radialRatio) * (1.0 - 0.25 * f);
    float angle = angle0 + f * 2.4 + sin(time * 1.1 + angle0) * 0.18;
    vec3 p = vec3(cos(angle) * radius, 0.06 + f * uRiseHeight, sin(angle) * radius);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float twinkle = 0.76 + 0.24 * sin(time * 5.8 + angle0 * 7.0);
    vBrightness = sin(f * 3.14159265) * twinkle;
    vHeat = 1.0 - f;
    gl_PointSize = (1.6 + vBrightness * 3.2) * max(0.75, uScaleFactor);
  }
`;

export const PORTAL_SPARKS_FRAGMENT = `
  varying float vBrightness;
  varying float vHeat;
  uniform vec3 uSparkCore;
  uniform vec3 uSparkEdge;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float radial = max(0.0, 1.0 - d);
    float core = pow(radial, 2.2);
    vec3 col = mix(uSparkEdge, uSparkCore, core * (0.45 + 0.55 * vHeat));
    float alpha = radial * vBrightness * 0.92;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;
