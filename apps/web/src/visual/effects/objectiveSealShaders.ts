import {
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";

export const cachedSealTextures = new Map<string, Texture>();
const sealTexturePromises = new Map<string, Promise<Texture | null>>();

export function resolvePublicAssetUrl(path: string): string {
  const rawBase =
    typeof import.meta.env.BASE_URL === "string" && import.meta.env.BASE_URL !== ""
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
      (texture) => {
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.anisotropy = 8;
        texture.needsUpdate = true;
        cachedSealTextures.set(resolvedUrl, texture);
        resolve(texture);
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

export const OBJECTIVE_SEAL_QUAD_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const OBJECTIVE_SEAL_FRAGMENT = `
  varying vec2 vUv;
  uniform float time;
  uniform sampler2D uSealMap;
  uniform float uHasMap;
  uniform float uActive;
  uniform float uUseNative;
  uniform float uHighlight;
  uniform vec3 uSealTint;
  uniform vec3 uGlowColor;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    float breathe = 0.90 + 0.10 * sin(time * 2.1);
    float runeSweep = 0.88 + 0.12 * sin(a * 4.0 - time * 1.45);
    float ringBand = smoothstep(0.46, 0.62, r) * (1.0 - smoothstep(0.84, 0.96, r));
    float highlightBoost = 1.0 + uHighlight * 0.28;
    float energy = mix(breathe, breathe * runeSweep, ringBand * 0.85) * highlightBoost;

    float groundGlow = exp(-3.4 * r * r) * (0.20 + uHighlight * 0.14) * breathe;

    if (uHasMap > 0.5) {
      vec4 tex = texture2D(uSealMap, vUv);
      float lum = max(tex.r, max(tex.g, tex.b));

      if (uActive < 0.5) {
        float alpha = tex.a * 0.36;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uSealTint * (0.45 + 0.55 * lum), alpha);
        return;
      }

      vec3 recolored = uSealTint * (lum * 1.16) + vec3(pow(lum, 3.0) * 0.42);
      vec3 sealCol = mix(recolored, tex.rgb * 1.18, uUseNative);

      vec3 finalCol = sealCol * energy + uGlowColor * groundGlow;
      float alpha = clamp(max(tex.a, groundGlow * 1.45), 0.0, 1.0);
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

export const OBJECTIVE_SEAL_SPARKS_VERTEX = `
  uniform float time;
  uniform float uRadiusMin;
  uniform float uRadiusMax;
  uniform float uRiseHeight;
  uniform float uScaleFactor;
  uniform float uHighlight;
  varying float vBrightness;
  varying float vHeat;

  void main() {
    float angle0 = position.x;
    float phase0 = position.y;
    float radialRatio = position.z;

    float f = fract(phase0 + time * (0.24 + uHighlight * 0.08));
    float radius = mix(uRadiusMin, uRadiusMax, radialRatio) * (1.0 - 0.22 * f);
    float angle = angle0 + f * 2.1 + sin(time * 1.05 + angle0) * 0.16;

    vec3 p = vec3(
      cos(angle) * radius,
      0.06 + f * uRiseHeight,
      sin(angle) * radius
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float twinkle = 0.74 + 0.26 * sin(time * 5.2 + angle0 * 6.5);
    vBrightness = sin(f * 3.14159265) * twinkle * (0.88 + uHighlight * 0.24);
    vHeat = 1.0 - f;
    gl_PointSize = (1.5 + vBrightness * 2.8) * max(0.75, uScaleFactor);
  }
`;

export const OBJECTIVE_SEAL_SPARKS_FRAGMENT = `
  varying float vBrightness;
  varying float vHeat;
  uniform vec3 uSparkCore;
  uniform vec3 uSparkEdge;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float radial = max(0.0, 1.0 - d);
    float core = pow(radial, 2.2);
    vec3 col = mix(uSparkEdge, uSparkCore, core * (0.45 + 0.55 * vHeat));
    float alpha = radial * vBrightness * 0.88;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;
