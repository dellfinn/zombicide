import * as THREE from "three";
import { SpriteNodeMaterial } from "three/webgpu";
import {
  attribute,
  cos,
  float,
  fract,
  mix,
  sin,
  smoothstep,
  texture as tslTexture,
  uniform,
  uv,
  vec3,
} from "three/tsl";
import { fnv1a32, type OutskirtsTorchLight } from "./outskirtsLayout";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials";

export interface QuarksVfxBundle {
  readonly smokeMesh: THREE.InstancedMesh;
  readonly emberMesh: THREE.InstancedMesh;
  readonly smokeGeometry: THREE.PlaneGeometry;
  readonly emberGeometry: THREE.PlaneGeometry;
  readonly smokeMaterial: SpriteNodeMaterial;
  readonly emberMaterial: SpriteNodeMaterial;
  readonly smokeTexture: THREE.Texture;
  readonly emberTexture: THREE.Texture;
  readonly uTime: { value: number };
}

const SMOKE_PER_BRAZIER = 20;
const SMOKE_PER_TORCH = 14;
const EMBERS_PER_BRAZIER = 18;
const EMBERS_PER_TORCH = 11;

function seededUnit(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000;
}

function seededRange(key: string, seed: number, minVal: number, maxVal: number): number {
  return minVal + (maxVal - minVal) * seededUnit(key, seed);
}

function createFallbackParticleTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

function createSmokeTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackParticleTexture();
  }
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.5, 0.5, 0.44, 0.65],
      [0.39, 0.45, 0.3, 0.45],
      [0.62, 0.47, 0.29, 0.42],
      [0.5, 0.38, 0.28, 0.38],
      [0.48, 0.61, 0.27, 0.36],
    ];
    for (const [cx, cy, r, alpha] of lobes) {
      const grad = ctx.createRadialGradient(
        cx * size,
        cy * size,
        0,
        cx * size,
        cy * size,
        r * size,
      );
      grad.addColorStop(0.0, `rgba(210, 218, 228, ${alpha})`);
      grad.addColorStop(0.45, `rgba(170, 180, 195, ${alpha * 0.55})`);
      grad.addColorStop(1.0, "rgba(120, 130, 145, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createEmberTexture(): THREE.Texture {
  if (typeof document === "undefined") {
    return createFallbackParticleTexture();
  }
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, "rgba(255, 250, 225, 1.0)");
    grad.addColorStop(0.28, "rgba(255, 185, 78, 0.92)");
    grad.addColorStop(0.62, "rgba(235, 92, 22, 0.38)");
    grad.addColorStop(1.0, "rgba(180, 40, 8, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function buildSmokeBatch(
  lights: readonly OutskirtsTorchLight[],
  smokeTexture: THREE.Texture,
  uTime: ReturnType<typeof uniform<number>>,
) {
  let totalCount = 0;
  for (const light of lights) {
    totalCount += light.id.includes("brazier") ? SMOKE_PER_BRAZIER : SMOKE_PER_TORCH;
  }

  const origins = new Float32Array(totalCount * 3);
  const velocities = new Float32Array(totalCount * 3);
  const params = new Float32Array(totalCount * 4);
  const seeds = new Float32Array(totalCount * 3);

  let idx = 0;
  for (let li = 0; li < lights.length; li++) {
    const light = lights[li];
    const isBrazier = light.id.includes("brazier");
    const count = isBrazier ? SMOKE_PER_BRAZIER : SMOKE_PER_TORCH;
    const baseSeed = fnv1a32(`smoke:${light.id}:${li}`, 1337);
    const coneRadius = isBrazier ? 0.16 : 0.08;
    const baseY = light.position[1] + OUTSKIRTS_GROUND_Y + 0.08;

    for (let i = 0; i < count; i++) {
      const key = `s_${i}`;
      const rAngle = seededRange(`${key}:ra`, baseSeed, 0, Math.PI * 2);
      const rDist = Math.sqrt(seededUnit(`${key}:rd`, baseSeed)) * coneRadius;
      const spreadAngle = seededRange(`${key}:sa`, baseSeed, 0, 0.28);
      const spreadYaw = seededRange(`${key}:sy`, baseSeed, 0, Math.PI * 2);
      const speed = seededRange(`${key}:sp`, baseSeed, 0.42, 0.72);
      const horiz = Math.sin(spreadAngle) * speed;

      origins[idx * 3] = light.position[0] + Math.cos(rAngle) * rDist;
      origins[idx * 3 + 1] = baseY;
      origins[idx * 3 + 2] = light.position[2] + Math.sin(rAngle) * rDist;

      velocities[idx * 3] = Math.cos(spreadYaw) * horiz;
      velocities[idx * 3 + 1] = Math.cos(spreadAngle) * speed;
      velocities[idx * 3 + 2] = Math.sin(spreadYaw) * horiz;

      params[idx * 4] = (i + seededUnit(`${key}:ph`, baseSeed) * 0.75) / count;
      params[idx * 4 + 1] = seededRange(`${key}:lf`, baseSeed, 2.4, 3.8);
      params[idx * 4 + 2] = seededRange(
        `${key}:sz`,
        baseSeed,
        isBrazier ? 0.3 : 0.2,
        isBrazier ? 0.48 : 0.34,
      );
      params[idx * 4 + 3] = seededRange(`${key}:rs`, baseSeed, -0.35, 0.35);

      seeds[idx * 3] = seededRange(`${key}:sr`, baseSeed, 0, Math.PI * 2);
      seeds[idx * 3 + 1] = seededUnit(`${key}:ns`, baseSeed);
      seeds[idx * 3 + 2] = seededUnit(`${key}:ct`, baseSeed);
      idx += 1;
    }
  }

  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origins, 3));
  geometry.setAttribute("aVelocity", new THREE.InstancedBufferAttribute(velocities, 3));
  geometry.setAttribute("aParams", new THREE.InstancedBufferAttribute(params, 4));
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 3));

  const aOrigin = attribute("aOrigin", "vec3");
  const aVelocity = attribute("aVelocity", "vec3");
  const aParams = attribute("aParams", "vec4");
  const aSeed = attribute("aSeed", "vec3");

  const age = fract(aParams.x.add(uTime.div(aParams.y)));
  const elapsed = age.mul(aParams.y);
  const wobbleX = sin(elapsed.mul(1.7).add(aSeed.y.mul(6.2831)))
    .mul(0.18)
    .mul(age);
  const wobbleZ = cos(elapsed.mul(1.4).add(aSeed.y.mul(9.4247)))
    .mul(0.18)
    .mul(age);

  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  material.positionNode = aOrigin.add(aVelocity.mul(elapsed)).add(vec3(wobbleX, 0.0, wobbleZ));
  material.scaleNode = aParams.z.mul(mix(float(0.65), float(2.55), age));
  material.rotationNode = aSeed.x.add(aParams.w.mul(elapsed));

  const texel = tslTexture(smokeTexture, uv());
  const startCol = mix(vec3(0.1, 0.12, 0.15), vec3(0.17, 0.19, 0.23), aSeed.z);
  const endCol = vec3(0.08, 0.1, 0.13);
  const smokeCol = mix(startCol, endCol, age);
  material.colorNode = smokeCol.mul(texel.rgb);

  const fadeIn = smoothstep(0.0, 0.18, age);
  const fadeOut = float(1.0).sub(smoothstep(0.55, 1.0, age));
  const baseAlpha = mix(float(0.3), float(0.42), aSeed.z);
  material.opacityNode = texel.a.mul(fadeIn).mul(fadeOut).mul(baseAlpha);

  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, totalCount));
  mesh.name = "outskirts-smoke-billboards";
  mesh.count = totalCount;
  mesh.renderOrder = 14;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const identity = new THREE.Matrix4();
  for (let i = 0; i < totalCount; i++) {
    mesh.setMatrixAt(i, identity);
  }
  mesh.instanceMatrix.needsUpdate = true;

  return { mesh, geometry, material };
}

function buildEmberBatch(
  lights: readonly OutskirtsTorchLight[],
  emberTexture: THREE.Texture,
  uTime: ReturnType<typeof uniform<number>>,
) {
  let totalCount = 0;
  for (const light of lights) {
    totalCount += light.id.includes("brazier") ? EMBERS_PER_BRAZIER : EMBERS_PER_TORCH;
  }

  const origins = new Float32Array(totalCount * 3);
  const velocities = new Float32Array(totalCount * 3);
  const params = new Float32Array(totalCount * 4);

  let idx = 0;
  for (let li = 0; li < lights.length; li++) {
    const light = lights[li];
    const isBrazier = light.id.includes("brazier");
    const count = isBrazier ? EMBERS_PER_BRAZIER : EMBERS_PER_TORCH;
    const baseSeed = fnv1a32(`embers:${light.id}:${li}`, 4242);
    const coneRadius = isBrazier ? 0.14 : 0.06;
    const baseY = light.position[1] + OUTSKIRTS_GROUND_Y + 0.04;

    for (let i = 0; i < count; i++) {
      const key = `e_${i}`;
      const rAngle = seededRange(`${key}:ra`, baseSeed, 0, Math.PI * 2);
      const rDist = Math.sqrt(seededUnit(`${key}:rd`, baseSeed)) * coneRadius;
      const spreadAngle = seededRange(`${key}:sa`, baseSeed, 0, 0.42);
      const spreadYaw = seededRange(`${key}:sy`, baseSeed, 0, Math.PI * 2);
      const speed = seededRange(`${key}:sp`, baseSeed, 0.62, 1.32);
      const horiz = Math.sin(spreadAngle) * speed;

      origins[idx * 3] = light.position[0] + Math.cos(rAngle) * rDist;
      origins[idx * 3 + 1] = baseY;
      origins[idx * 3 + 2] = light.position[2] + Math.sin(rAngle) * rDist;

      velocities[idx * 3] = Math.cos(spreadYaw) * horiz;
      velocities[idx * 3 + 1] = Math.cos(spreadAngle) * speed;
      velocities[idx * 3 + 2] = Math.sin(spreadYaw) * horiz;

      params[idx * 4] = (i + seededUnit(`${key}:ph`, baseSeed) * 0.8) / count;
      params[idx * 4 + 1] = seededRange(`${key}:lf`, baseSeed, 1.4, 2.7);
      params[idx * 4 + 2] = seededRange(`${key}:sz`, baseSeed, 0.045, 0.095);
      params[idx * 4 + 3] = seededUnit(`${key}:ws`, baseSeed);
      idx += 1;
    }
  }

  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origins, 3));
  geometry.setAttribute("aVelocity", new THREE.InstancedBufferAttribute(velocities, 3));
  geometry.setAttribute("aParams", new THREE.InstancedBufferAttribute(params, 4));

  const aOrigin = attribute("aOrigin", "vec3");
  const aVelocity = attribute("aVelocity", "vec3");
  const aParams = attribute("aParams", "vec4");

  const age = fract(aParams.x.add(uTime.div(aParams.y)));
  const elapsed = age.mul(aParams.y);
  const wobbleX = sin(elapsed.mul(3.1).add(aParams.w.mul(6.2831)))
    .mul(0.24)
    .mul(age);
  const wobbleZ = cos(elapsed.mul(2.7).add(aParams.w.mul(11.31)))
    .mul(0.24)
    .mul(age);

  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  material.positionNode = aOrigin.add(aVelocity.mul(elapsed)).add(vec3(wobbleX, 0.0, wobbleZ));
  material.scaleNode = aParams.z.mul(float(1.0).sub(age.mul(age)));

  const texel = tslTexture(emberTexture, uv());
  const hotCol = vec3(2.25, 1.25, 0.35);
  const midCol = vec3(1.65, 0.44, 0.09);
  const coolCol = vec3(0.48, 0.12, 0.04);
  const emberCol = mix(
    mix(hotCol, midCol, smoothstep(0.0, 0.68, age)),
    coolCol,
    smoothstep(0.68, 1.0, age),
  );
  material.colorNode = emberCol.mul(texel.rgb);

  const fadeIn = smoothstep(0.0, 0.12, age);
  const fadeOut = float(1.0).sub(smoothstep(0.72, 1.0, age));
  material.opacityNode = texel.a.mul(fadeIn).mul(fadeOut);

  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, totalCount));
  mesh.name = "outskirts-ember-billboards";
  mesh.count = totalCount;
  mesh.renderOrder = 15;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const identity = new THREE.Matrix4();
  for (let i = 0; i < totalCount; i++) {
    mesh.setMatrixAt(i, identity);
  }
  mesh.instanceMatrix.needsUpdate = true;

  return { mesh, geometry, material };
}

export function buildOutskirtsQuarksBundle(
  lights: readonly OutskirtsTorchLight[],
): QuarksVfxBundle {
  const uTime = uniform(0);
  const smokeTexture = createSmokeTexture();
  const emberTexture = createEmberTexture();
  const smoke = buildSmokeBatch(lights, smokeTexture, uTime);
  const ember = buildEmberBatch(lights, emberTexture, uTime);

  return {
    smokeMesh: smoke.mesh,
    emberMesh: ember.mesh,
    smokeGeometry: smoke.geometry,
    emberGeometry: ember.geometry,
    smokeMaterial: smoke.material,
    emberMaterial: ember.material,
    smokeTexture,
    emberTexture,
    uTime,
  };
}
