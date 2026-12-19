// Orthographic ray, from the tabletop towards the viewer. The opaque tiles
// occlude the exterior volume so the map remains legible at any zoom.
uniform highp sampler3D field;
uniform float time;
uniform vec2 halfBoard;
uniform vec2 boardCenter;
uniform vec3 uTorchPos[4];
uniform int uTorchCount;
varying vec3 world;

float n(vec3 p) { return texture(field, p / 64.).r; }

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; ++i) {
    v += a * n(vec3(p, float(i) * 7.3));
    p = rot * p * 2.07 + vec2(11.4, 5.2);
    a *= 0.5;
  }
  return v;
}

float edge(vec2 p) {
  vec2 d = abs(p - boardCenter) - halfBoard;
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Irregular medieval cobblestones scaled finely to DEFAULT_TILE_SIZE = 5.0
vec3 cobblestone(vec2 p, out float mortarMask, out float stoneHeight) {
  vec2 warp = vec2(
    n(vec3(p * 0.48, 3.1)) - 0.5,
    n(vec3(p * 0.48, 9.7)) - 0.5
  ) * 0.36;
  vec2 q = (p + warp) * vec2(2.25, 2.65);

  float row = floor(q.y);
  q.x += mod(row, 2.0) * 0.5 + (hash22(vec2(row, 1.7)).x - 0.5) * 0.32;

  vec2 cell = floor(q);
  vec2 f = fract(q);

  float minDist = 8.0;
  float secondDist = 8.0;
  vec2 bestId = cell;
  vec2 bestDiff = vec2(0.0);

  for (int dy = -1; dy <= 1; ++dy) {
    for (int dx = -1; dx <= 1; ++dx) {
      vec2 neighbor = vec2(float(dx), float(dy));
      vec2 id = cell + neighbor;
      vec2 rnd = hash22(id);
      vec2 pt = neighbor + 0.18 + 0.64 * rnd;
      vec2 diff = pt - f;
      float d = length(diff * vec2(1.0, 1.12));
      if (d < minDist) {
        secondDist = minDist;
        minDist = d;
        bestId = id;
        bestDiff = diff;
      } else if (d < secondDist) {
        secondDist = d;
      }
    }
  }

  float border = secondDist - minDist;
  vec2 stoneRnd = hash22(bestId + 17.3);

  mortarMask = 1.0 - smoothstep(0.045, 0.16, border);
  float bevel = smoothstep(0.045, 0.29, border);

  vec2 stoneDir = normalize(bestDiff + vec2(0.0001));
  float rimLight = clamp(dot(stoneDir, normalize(vec2(-0.62, -0.78))) * 0.5 + 0.5, 0.0, 1.0);

  float grain = n(vec3(p * 12.0, stoneRnd.x * 31.0)) * 0.60
              + n(vec3(p * 30.0, stoneRnd.y * 19.0)) * 0.40;

  stoneHeight = clamp(bevel * (0.50 + 0.50 * grain) * (1.0 - mortarMask * 0.92), 0.0, 1.0);

  // Desaturated dark graphite-slate stone palette (#11161c - #252c34)
  vec3 stoneDark  = vec3(0.008, 0.010, 0.013);
  vec3 stoneMid   = vec3(0.020, 0.025, 0.032);
  vec3 stoneLight = vec3(0.042, 0.049, 0.059);
  vec3 mortarCol  = vec3(0.003, 0.004, 0.005);

  float tone = clamp(stoneRnd.x * 0.50 + grain * 0.30 + rimLight * 0.20, 0.0, 1.0);
  vec3 stoneCol = mix(stoneDark, stoneMid, smoothstep(0.0, 0.58, tone));
  stoneCol = mix(stoneCol, stoneLight, smoothstep(0.48, 1.0, tone) * bevel);
  stoneCol *= 0.60 + 0.58 * bevel * (0.72 + 0.56 * rimLight);

  return mix(stoneCol, mortarCol, mortarMask);
}

// Organic compacted dark mud & worn earth patches
vec3 darkEarth(vec2 p, out float earthHeight) {
  float macro = fbm2(p * 0.65);
  float detail = n(vec3(p * 10.5, 14.0)) * 0.6 + n(vec3(p * 26.0, 21.0)) * 0.4;
  earthHeight = clamp(macro * 0.75 + detail * 0.25, 0.0, 1.0);
  vec3 mudDark = vec3(0.006, 0.007, 0.009);
  vec3 mudMid  = vec3(0.015, 0.018, 0.022);
  vec3 mudCool = vec3(0.019, 0.020, 0.023);
  vec3 col = mix(mudDark, mudMid, smoothstep(0.22, 0.78, macro));
  return mix(col, mudCool, detail * 0.26);
}

void main() {
  float dist = edge(world.xz);
  float mortar = 0.0;
  float stoneH = 0.0;
  float earthH = 0.0;
  vec3 stones = cobblestone(world.xz, mortar, stoneH);
  vec3 earth = darkEarth(world.xz, earthH);

  // Organic blend between cobblestones and worn dirt patches
  float wearNoise = fbm2(world.xz * 0.23 + vec2(3.7, -2.1));
  float earthMask = smoothstep(0.44, 0.72, wearNoise + mortar * 0.25);
  vec3 ground = mix(stones, earth, earthMask);
  float groundH = mix(stoneH, earthH * 0.65, earthMask);

  // Subtle damp moss/grime in mortar crevices
  ground = mix(ground, vec3(0.007, 0.010, 0.012), mortar * (1.0 - earthMask) * 0.28);

  // Subtle dark rainwater puddles in depressions
  float puddleField = fbm2(world.xz * 0.18 + vec2(-5.4, 3.8));
  float puddleBias = smoothstep(0.4, 4.0, dist) * (0.88 + 0.28 * smoothstep(2.0, -7.0, world.x));
  float puddleDepth = (puddleField * puddleBias) - (0.50 + groundH * 0.22);
  float wetMargin = smoothstep(-0.08, 0.02, puddleDepth);
  float puddleMask = smoothstep(0.0, 0.06, puddleDepth);

  ground *= mix(1.0, 0.58, wetMargin * (1.0 - puddleMask * 0.4));

  float ripple = n(vec3(world.xz * 4.2 + vec2(time * 0.12, -time * 0.08), 5.0));
  float skyCloud = fbm2(world.xz * 0.30 + vec2(time * 0.03, time * 0.015));
  vec3 moonRefl = mix(vec3(0.015, 0.022, 0.031), vec3(0.045, 0.062, 0.082), smoothstep(0.30, 0.76, skyCloud * 0.8 + ripple * 0.2));
  ground = mix(ground, moonRefl, puddleMask * 0.78);

  // Smooth contact ambient occlusion hugging the board frame without hiding the gold trim
  float boardAO = mix(0.45, 1.0, smoothstep(-0.10, 1.35, dist));
  ground *= boardAO;

  // Tighter, focused warm amber torch/brazier pools (#ff8b38 in linear space)
  vec3 torchAmber = vec3(1.0, 0.35, 0.07);
  vec3 torchGlow = vec3(0.0);
  vec3 fogWarmth = vec3(0.0);
  for (int i = 0; i < 4; ++i) {
    if (i >= uTorchCount) break;
    vec2 toLight = world.xz - uTorchPos[i].xz;
    float d2 = dot(toLight, toLight);
    float flicker = 1.0 + 0.05 * sin(time * 4.3 + float(i) * 2.17) + 0.028 * sin(time * 9.7 + float(i) * 4.1);
    float falloff = exp(-d2 * 0.34) * flicker;
    float core = exp(-d2 * 1.65) * flicker;
    float surfaceCatch = mix(0.45 + 0.85 * groundH, 1.35, puddleMask);
    torchGlow += torchAmber * (falloff * 0.045 * surfaceCatch + core * 0.092);
    fogWarmth += torchAmber * exp(-d2 * 0.19) * 0.009 * flicker;
  }
  ground += torchGlow * boardAO;

  // Optimized 6-step layered low-lying dark graphite-blue war fog
  vec3 eye = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  vec3 stepRay = eye * (0.40 / max(0.38, eye.y));
  vec3 p = world + stepRay * 0.45;
  vec3 driftA = vec3(time * 0.050, 0.0, time * 0.020);
  vec3 driftB = vec3(-time * 0.026, 0.0, time * 0.034);

  float fog = 0.0;
  for (int i = 0; i < 6; ++i) {
    vec3 q = p * vec3(0.82, 1.20, 0.82) - driftA;
    float baseBank = 0.56 * n(q) + 0.28 * n(q * 2.4 + driftB) + 0.16 * n(q * 6.5);
    float wisp = smoothstep(0.38, 0.78, baseBank);
    float ringGate = smoothstep(0.32, 3.2, edge(p.xz));
    fog += (1.0 - fog) * wisp * ringGate * 0.38;
    p += stepRay;
  }

  float ribbon = fbm2(world.xz * 0.19 - driftA.xz * 1.4);
  float lowMist = smoothstep(0.42, 0.82, ribbon) * smoothstep(0.5, 4.5, dist);
  float totalFog = clamp(fog * 0.72 + lowMist * 0.32, 0.0, 0.78);

  float depth = smoothstep(-4.0, 9.0, -world.z);
  vec3 fogDark = vec3(0.018, 0.028, 0.039);
  vec3 fogLight = vec3(0.036, 0.052, 0.072);
  vec3 fogTint = mix(fogDark, fogLight, clamp(depth * 0.60 + fog * 0.55, 0.0, 1.0)) + fogWarmth;

  vec3 color = mix(ground, fogTint, totalFog * 0.68);

  // Soft radial + rectangular outer vignette darkening smoothly toward outer perimeter
  vec2 rel = world.xz - boardCenter;
  float radialDist = length(rel / max(halfBoard + vec2(4.0), vec2(1.0)));
  float outerRect = smoothstep(2.6, 12.2, dist);
  float outerRad = smoothstep(1.02, 2.28, radialDist);
  float vignette = 1.0 - clamp(outerRect * 0.55 + outerRad * 0.45, 0.0, 0.78);
  color *= vignette;
  color = mix(vec3(0.005, 0.007, 0.009), color, smoothstep(14.2, 4.2, dist));

  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
