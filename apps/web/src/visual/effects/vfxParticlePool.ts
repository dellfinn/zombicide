import {
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  PlaneGeometry,
} from "three";
import type { SpriteNodeMaterial } from "three/webgpu";
import type { WorldVec3 } from "../board";
import {
  resolveQualityBudget,
  resolveZombieImpactProfile,
  type VfxBurstSpec,
  type VfxPoolChannel,
  type VfxQualityTier,
  type VfxRecipe,
  type VfxZombieClass,
} from "./vfxCatalog.ts";
import { createPoolSpriteMaterial } from "./vfxShaders.ts";

const POOL_CHANNELS: readonly VfxPoolChannel[] = [
  "spark_add",
  "blood_norm",
  "smoke_norm",
  "arcane_add",
];

const CHANNEL_RENDER_ORDER: Readonly<Record<VfxPoolChannel, number>> = {
  smoke_norm: 19,
  blood_norm: 21,
  spark_add: 25,
  arcane_add: 26,
};

interface ChannelBuffer {
  readonly channel: VfxPoolChannel;
  readonly capacity: number;
  readonly additive: boolean;
  readonly geometry: PlaneGeometry;
  readonly material: SpriteNodeMaterial;
  readonly mesh: InstancedMesh;
  readonly offsetAttr: InstancedBufferAttribute;
  readonly scaleAttr: InstancedBufferAttribute;
  readonly colorAttr: InstancedBufferAttribute;
  readonly alphaAttr: InstancedBufferAttribute;
  readonly offsets: Float32Array;
  readonly scales: Float32Array;
  readonly colors: Float32Array;
  readonly alphas: Float32Array;
  // Simulation SOA arrays (zero per-particle heap objects!)
  readonly active: Uint8Array;
  readonly age: Float32Array;
  readonly delay: Float32Array;
  readonly life: Float32Array;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly originX: Float32Array;
  readonly originZ: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly velZ: Float32Array;
  readonly gravityY: Float32Array;
  readonly drag: Float32Array;
  readonly orbitSpeed: Float32Array;
  readonly baseSize: Float32Array;
  readonly alphaStart: Float32Array;
  readonly sr: Float32Array;
  readonly sg: Float32Array;
  readonly sb: Float32Array;
  readonly er: Float32Array;
  readonly eg: Float32Array;
  readonly eb: Float32Array;
  cursor: number;
  activeCount: number;
  dirty: boolean;
}

export interface VfxPoolStats {
  readonly activeParticles: number;
  readonly totalCapacity: number;
  readonly activeByChannel: Readonly<Record<VfxPoolChannel, number>>;
}

export interface VfxSpawnRecipeParams {
  readonly recipe: VfxRecipe;
  readonly target: WorldVec3;
  readonly origin?: WorldVec3;
  readonly direction?: WorldVec3;
  readonly zombieClass?: VfxZombieClass;
  readonly scale?: number;
  readonly seed?: number;
  readonly quality?: VfxQualityTier;
}

function nextSeededUnit(state: { seed: number }): number {
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function createChannelBuffer(channel: VfxPoolChannel, capacity: number): ChannelBuffer {
  const offsets = new Float32Array(capacity * 3);
  const scales = new Float32Array(capacity);
  const colors = new Float32Array(capacity * 3);
  const alphas = new Float32Array(capacity);

  const geometry = new PlaneGeometry(1, 1);
  const offsetAttr = new InstancedBufferAttribute(offsets, 3);
  const scaleAttr = new InstancedBufferAttribute(scales, 1);
  const colorAttr = new InstancedBufferAttribute(colors, 3);
  const alphaAttr = new InstancedBufferAttribute(alphas, 1);

  offsetAttr.setUsage(DynamicDrawUsage);
  scaleAttr.setUsage(DynamicDrawUsage);
  colorAttr.setUsage(DynamicDrawUsage);
  alphaAttr.setUsage(DynamicDrawUsage);

  geometry.setAttribute("aOffset", offsetAttr);
  geometry.setAttribute("aScale", scaleAttr);
  geometry.setAttribute("aColor", colorAttr);
  geometry.setAttribute("aAlpha", alphaAttr);

  const material = createPoolSpriteMaterial(channel);
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.name = `vfx-pool-${channel}`;
  mesh.frustumCulled = false;
  mesh.renderOrder = CHANNEL_RENDER_ORDER[channel];
  mesh.raycast = () => {};

  return {
    channel,
    capacity,
    additive: channel === "spark_add" || channel === "arcane_add",
    geometry,
    material,
    mesh,
    offsetAttr,
    scaleAttr,
    colorAttr,
    alphaAttr,
    offsets,
    scales,
    colors,
    alphas,
    active: new Uint8Array(capacity),
    age: new Float32Array(capacity),
    delay: new Float32Array(capacity),
    life: new Float32Array(capacity),
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    posZ: new Float32Array(capacity),
    originX: new Float32Array(capacity),
    originZ: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    velZ: new Float32Array(capacity),
    gravityY: new Float32Array(capacity),
    drag: new Float32Array(capacity),
    orbitSpeed: new Float32Array(capacity),
    baseSize: new Float32Array(capacity),
    alphaStart: new Float32Array(capacity),
    sr: new Float32Array(capacity),
    sg: new Float32Array(capacity),
    sb: new Float32Array(capacity),
    er: new Float32Array(capacity),
    eg: new Float32Array(capacity),
    eb: new Float32Array(capacity),
    cursor: 0,
    activeCount: 0,
    dirty: false,
  };
}

function computeDirectionXZ(
  origin: WorldVec3 | undefined,
  target: WorldVec3,
  explicitDir: WorldVec3 | undefined,
): readonly [number, number, number] {
  if (explicitDir) {
    const len = Math.hypot(explicitDir[0], explicitDir[1], explicitDir[2]);
    if (len > 1e-4) return [explicitDir[0] / len, explicitDir[1] / len, explicitDir[2] / len];
  }
  if (origin) {
    const dx = target[0] - origin[0];
    const dz = target[2] - origin[2];
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) return [dx / len, 0.15, dz / len];
  }
  return [0, 0.25, 1];
}

/**
 * Pooled, zero-allocation GPU InstancedMesh particle engine supporting all combat/magic/zombie VFX.
 */
export class VfxParticlePool {
  readonly root: Group;
  private readonly channels: Readonly<Record<VfxPoolChannel, ChannelBuffer>>;
  private readonly capacityPerChannel: number;

  constructor(quality: VfxQualityTier = "high") {
    const budget = resolveQualityBudget(quality);
    this.capacityPerChannel = budget.maxParticlesPerChannel;
    this.root = new Group();
    this.root.name = "vfx-particle-pool-root";

    const built: Record<string, ChannelBuffer> = {};
    for (const ch of POOL_CHANNELS) {
      const buf = createChannelBuffer(ch, this.capacityPerChannel);
      built[ch] = buf;
      this.root.add(buf.mesh);
    }
    this.channels = built as Record<VfxPoolChannel, ChannelBuffer>;
  }

  spawnBurst(params: {
    readonly spec: VfxBurstSpec;
    readonly position: WorldVec3;
    readonly dirX: number;
    readonly dirY: number;
    readonly dirZ: number;
    readonly scale: number;
    readonly countMultiplier: number;
    readonly rng: { seed: number };
  }): number {
    const { spec, position, dirX, dirY, dirZ, scale, countMultiplier, rng } = params;
    const buf = this.channels[spec.channel];
    const count = Math.max(1, Math.round(spec.count * countMultiplier));
    const ox = position[0];
    const oy = position[1] + spec.elevationY * scale;
    const oz = position[2];
    const [sr, sg, sb] = spec.colorStart;
    const [er, eg, eb] = spec.colorEnd;
    const orbit = spec.orbitSpeed ?? 0;
    const bias = spec.directionalBias;

    for (let i = 0; i < count; i += 1) {
      const slot = buf.cursor;
      buf.cursor = (slot + 1) % buf.capacity;

      // Sample organic velocity vector blending spherical spread + attack direction
      const theta = nextSeededUnit(rng) * Math.PI * 2;
      const cosPhi = nextSeededUnit(rng) * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const rx = Math.cos(theta) * sinPhi;
      const ry = Math.abs(cosPhi) * 0.7 + cosPhi * 0.3;
      const rz = Math.sin(theta) * sinPhi;

      const absBias = Math.abs(bias);
      const signBias = bias < 0 ? -1 : 1;
      let vx = rx * (1 - absBias * 0.65) + dirX * signBias * absBias;
      let vy = ry * (1 - absBias * 0.5) + (dirY + 0.35) * absBias;
      let vz = rz * (1 - absBias * 0.65) + dirZ * signBias * absBias;
      const vLen = Math.hypot(vx, vy, vz) || 1;
      const speed = (spec.speedMin + (spec.speedMax - spec.speedMin) * nextSeededUnit(rng)) * scale;
      vx = (vx / vLen) * speed;
      vy = (vy / vLen) * speed;
      vz = (vz / vLen) * speed;

      const rOffset = spec.emitterRadius * scale * (0.15 + 0.85 * nextSeededUnit(rng));
      buf.active[slot] = 1;
      buf.age[slot] = 0;
      buf.delay[slot] = spec.delaySec;
      buf.life[slot] = Math.max(
        0.06,
        spec.lifeMin + (spec.lifeMax - spec.lifeMin) * nextSeededUnit(rng),
      );
      buf.posX[slot] = ox + rx * rOffset;
      buf.posY[slot] = Math.max(0.04, oy + ry * rOffset * 0.5);
      buf.posZ[slot] = oz + rz * rOffset;
      buf.originX[slot] = ox;
      buf.originZ[slot] = oz;
      buf.velX[slot] = vx;
      buf.velY[slot] = vy;
      buf.velZ[slot] = vz;
      buf.gravityY[slot] = spec.gravityY;
      buf.drag[slot] = spec.drag;
      buf.orbitSpeed[slot] = orbit;
      buf.baseSize[slot] =
        (spec.sizeMin + (spec.sizeMax - spec.sizeMin) * nextSeededUnit(rng)) * scale;
      buf.alphaStart[slot] = spec.alphaStart;
      buf.sr[slot] = sr;
      buf.sg[slot] = sg;
      buf.sb[slot] = sb;
      buf.er[slot] = er;
      buf.eg[slot] = eg;
      buf.eb[slot] = eb;
    }

    buf.dirty = true;
    return count;
  }

  spawnRecipe(params: VfxSpawnRecipeParams): number {
    const { recipe, target, origin, direction, zombieClass, scale = 1, seed = 1, quality = "high" } =
      params;
    const budget = resolveQualityBudget(quality);
    const [dirX, dirY, dirZ] = computeDirectionXZ(origin, target, direction);
    const rng = { seed: (seed * 2654435761) >>> 0 || 1337 };
    let spawned = 0;

    for (let i = 0; i < recipe.bursts.length; i += 1) {
      const burst = recipe.bursts[i];
      if (!budget.enableSecondaryBursts && i > 0) continue;
      const pos = burst.atOrigin && origin ? origin : target;
      spawned += this.spawnBurst({
        spec: burst,
        position: pos,
        dirX,
        dirY,
        dirZ,
        scale,
        countMultiplier: budget.countMultiplier,
        rng,
      });
    }

    // Class-specific blood / gore / supernatural reaction on living zombie impacts
    if (recipe.hasBloodReaction && recipe.bloodScale > 0) {
      const zProfile = resolveZombieImpactProfile(zombieClass);
      const bloodSpec: VfxBurstSpec = {
        channel: "blood_norm",
        count: Math.round(16 * recipe.bloodScale * zProfile.bloodCountScale),
        delaySec: recipe.timing.anticipationSec,
        colorStart: zProfile.bloodColorStart,
        colorEnd: zProfile.bloodColorEnd,
        alphaStart: 0.9,
        speedMin: 1.5 * zProfile.bloodSpeedScale,
        speedMax: 4.3 * zProfile.bloodSpeedScale,
        sizeMin: 0.08 * zProfile.bloodSizeScale,
        sizeMax: 0.24 * zProfile.bloodSizeScale,
        lifeMin: 0.28,
        lifeMax: 0.68,
        gravityY: -10.4,
        drag: 1.6,
        spreadRad: 0.92,
        emitterRadius: 0.14 * zProfile.bloodSizeScale,
        elevationY: 0.56,
        directionalBias: 0.72,
      };
      spawned += this.spawnBurst({
        spec: bloodSpec,
        position: target,
        dirX,
        dirY,
        dirZ,
        scale,
        countMultiplier: budget.countMultiplier,
        rng,
      });

      // Abomination / Necromancer extra supernatural/kinetic burst
      if (zProfile.secondaryEnergyColor && budget.enableSecondaryBursts) {
        const extraSpec: VfxBurstSpec = {
          channel: "arcane_add",
          count: 12,
          delaySec: recipe.timing.anticipationSec,
          colorStart: zProfile.secondaryEnergyColor,
          colorEnd: zProfile.bloodColorEnd,
          alphaStart: 0.9,
          speedMin: 1.4,
          speedMax: 3.4,
          sizeMin: 0.06,
          sizeMax: 0.14,
          lifeMin: 0.24,
          lifeMax: 0.58,
          gravityY: zombieClass === "necromancer" ? 1.6 : -6.5,
          drag: 1.9,
          spreadRad: 1.2,
          emitterRadius: 0.2,
          elevationY: 0.62,
          directionalBias: 0.3,
          orbitSpeed: zombieClass === "necromancer" ? 4.2 : 0,
        };
        spawned += this.spawnBurst({
          spec: extraSpec,
          position: target,
          dirX,
          dirY,
          dirZ,
          scale,
          countMultiplier: budget.countMultiplier,
          rng,
        });
      }
    }

    return spawned;
  }

  update(rawDt: number): boolean {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    let anyActive = false;

    for (const ch of POOL_CHANNELS) {
      const buf = this.channels[ch];
      if (!buf.dirty && buf.activeCount === 0) continue;

      let alive = 0;
      const cap = buf.capacity;
      for (let i = 0; i < cap; i += 1) {
        if (buf.active[i] === 0) continue;

        if (buf.delay[i] > 0) {
          buf.delay[i] -= dt;
          buf.scales[i] = 0;
          buf.alphas[i] = 0;
          alive += 1;
          continue;
        }

        const nextAge = buf.age[i] + dt;
        const life = buf.life[i];
        if (nextAge >= life) {
          buf.active[i] = 0;
          buf.scales[i] = 0;
          buf.alphas[i] = 0;
          continue;
        }

        buf.age[i] = nextAge;
        const norm = nextAge / life;
        const dragMul = Math.max(0.05, 1 - buf.drag[i] * dt);
        buf.velX[i] *= dragMul;
        buf.velZ[i] *= dragMul;
        buf.velY[i] = buf.velY[i] * Math.max(0.25, 1 - buf.drag[i] * 0.4 * dt) + buf.gravityY[i] * dt;

        let px = buf.posX[i] + buf.velX[i] * dt;
        let py = buf.posY[i] + buf.velY[i] * dt;
        let pz = buf.posZ[i] + buf.velZ[i] * dt;

        // Ground splatter clamp so blood/debris never sink beneath tabletop Y=0
        if (py < 0.04) {
          py = 0.04;
          buf.velY[i] = 0;
          buf.velX[i] *= 0.65;
          buf.velZ[i] *= 0.65;
        }

        const orbit = buf.orbitSpeed[i];
        if (orbit !== 0) {
          const rx = px - buf.originX[i];
          const rz = pz - buf.originZ[i];
          const ang = orbit * dt;
          const c = Math.cos(ang);
          const s = Math.sin(ang);
          px = buf.originX[i] + rx * c - rz * s;
          pz = buf.originZ[i] + rx * s + rz * c;
        }

        buf.posX[i] = px;
        buf.posY[i] = py;
        buf.posZ[i] = pz;

        const i3 = i * 3;
        buf.offsets[i3] = px;
        buf.offsets[i3 + 1] = py;
        buf.offsets[i3 + 2] = pz;

        // Organic size curves: sparks/arcane sharpen & vanish; smoke expands & thins; blood stays punchy
        let sizeCurve: number;
        if (buf.additive) {
          sizeCurve = 1.0 - norm * norm * 0.88;
        } else if (ch === "smoke_norm") {
          sizeCurve = 0.55 + Math.sqrt(norm) * 1.05;
        } else {
          sizeCurve = 0.72 + Math.sin(norm * Math.PI * 0.7) * 0.42;
        }
        buf.scales[i] = buf.baseSize[i] * sizeCurve;

        buf.colors[i3] = buf.sr[i] + (buf.er[i] - buf.sr[i]) * norm;
        buf.colors[i3 + 1] = buf.sg[i] + (buf.eg[i] - buf.sg[i]) * norm;
        buf.colors[i3 + 2] = buf.sb[i] + (buf.eb[i] - buf.sb[i]) * norm;

        const fadeIn = norm < 0.12 ? norm / 0.12 : 1;
        const fadeOut = norm > 0.4 ? 1 - (norm - 0.4) / 0.6 : 1;
        buf.alphas[i] = Math.max(0, buf.alphaStart[i] * fadeIn * fadeOut * fadeOut);
        alive += 1;
      }

      buf.activeCount = alive;
      buf.offsetAttr.needsUpdate = true;
      buf.scaleAttr.needsUpdate = true;
      buf.colorAttr.needsUpdate = true;
      buf.alphaAttr.needsUpdate = true;
      buf.dirty = alive > 0;
      if (alive > 0) anyActive = true;
    }

    return anyActive;
  }

  clear(): void {
    for (const ch of POOL_CHANNELS) {
      const buf = this.channels[ch];
      buf.active.fill(0);
      buf.scales.fill(0);
      buf.alphas.fill(0);
      buf.activeCount = 0;
      buf.dirty = false;
      buf.scaleAttr.needsUpdate = true;
      buf.alphaAttr.needsUpdate = true;
    }
  }

  getStats(): VfxPoolStats {
    const activeByChannel: Record<VfxPoolChannel, number> = {
      spark_add: this.channels.spark_add.activeCount,
      blood_norm: this.channels.blood_norm.activeCount,
      smoke_norm: this.channels.smoke_norm.activeCount,
      arcane_add: this.channels.arcane_add.activeCount,
    };
    const activeParticles =
      activeByChannel.spark_add +
      activeByChannel.blood_norm +
      activeByChannel.smoke_norm +
      activeByChannel.arcane_add;
    return {
      activeParticles,
      totalCapacity: this.capacityPerChannel * POOL_CHANNELS.length,
      activeByChannel,
    };
  }

  dispose(): void {
    for (const ch of POOL_CHANNELS) {
      const buf = this.channels[ch];
      this.root.remove(buf.mesh);
      buf.geometry.dispose();
      buf.material.dispose();
      buf.mesh.dispose();
    }
  }
}
