import { useEffect, useRef } from "react";
import type { GraphicsQuality } from "../../gameSettings";
import { resolveHomeAtmosphereBudget, type ParallaxVector } from "./homeContent";
import styles from "./HomeScreen.module.css";

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  freq: number;
  depth: number;
  hue: number;
  life: number;
  maxLife: number;
}

interface AshParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  phase: number;
}

interface MistPlume {
  x: number;
  y: number;
  radius: number;
  speed: number;
  alpha: number;
  warmth: number;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

function resetEmber(
  ember: EmberParticle,
  width: number,
  height: number,
  rng: () => number,
  initialSpread: boolean,
): void {
  const depth = 0.35 + rng() * 0.95;
  // Concentra mais brasas emergindo do lado direito/central (chamas da batalha)
  const biasRight = rng() < 0.72 ? 0.28 + rng() * 0.74 : rng();
  ember.x = biasRight * width;
  ember.y = initialSpread ? rng() * height : height + 10 + rng() * 70;
  ember.vx = (rng() - 0.38) * 28 * depth;
  ember.vy = -(22 + rng() * 64) * depth;
  ember.size = (1.1 + rng() * 2.6) * (0.55 + depth * 0.65);
  ember.alpha = 0.45 + rng() * 0.55;
  ember.phase = rng() * Math.PI * 2;
  ember.freq = 1.2 + rng() * 2.8;
  ember.depth = depth;
  ember.hue = 18 + rng() * 28;
  ember.maxLife = 4 + rng() * 6.5;
  ember.life = initialSpread ? rng() * ember.maxLife : 0;
}

function resetAsh(
  ash: AshParticle,
  width: number,
  height: number,
  rng: () => number,
  initialSpread: boolean,
): void {
  ash.x = rng() * width;
  ash.y = initialSpread ? rng() * height : -12 - rng() * 40;
  ash.vx = -12 - rng() * 22;
  ash.vy = 10 + rng() * 18;
  ash.size = 1.2 + rng() * 2.4;
  ash.alpha = 0.14 + rng() * 0.22;
  ash.angle = rng() * Math.PI * 2;
  ash.spin = (rng() - 0.5) * 1.4;
  ash.phase = rng() * Math.PI * 2;
}

export interface HomeAtmosphereCanvasProps {
  readonly graphicsQuality: GraphicsQuality;
  readonly reducedMotion: boolean;
  readonly parallaxRef: { readonly current: ParallaxVector };
}

export function HomeAtmosphereCanvas({
  graphicsQuality,
  reducedMotion,
  parallaxRef,
}: HomeAtmosphereCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (ctx === null) return;

    const budget = resolveHomeAtmosphereBudget(graphicsQuality, reducedMotion);
    const rng = createSeededRng(20_261_226);

    let width = Math.max(320, globalThis.innerWidth);
    let height = Math.max(320, globalThis.innerHeight);

    const resize = () => {
      width = Math.max(320, globalThis.innerWidth);
      height = Math.max(320, globalThis.innerHeight);
      const dpr = Math.min(globalThis.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const embers: EmberParticle[] = [];
    for (let i = 0; i < budget.emberCount; i += 1) {
      const ember: EmberParticle = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 1.5,
        alpha: 0.7,
        phase: 0,
        freq: 2,
        depth: 1,
        hue: 28,
        life: 0,
        maxLife: 5,
      };
      resetEmber(ember, width, height, rng, true);
      embers.push(ember);
    }

    const ashes: AshParticle[] = [];
    for (let i = 0; i < budget.ashCount; i += 1) {
      const ash: AshParticle = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 1.5,
        alpha: 0.2,
        angle: 0,
        spin: 0.4,
        phase: 0,
      };
      resetAsh(ash, width, height, rng, true);
      ashes.push(ash);
    }

    const mists: MistPlume[] = [];
    for (let i = 0; i < budget.mistCount; i += 1) {
      mists.push({
        x: rng() * width,
        y: height * (0.58 + rng() * 0.42),
        radius: Math.min(width, height) * (0.28 + rng() * 0.24),
        speed: 6 + rng() * 12,
        alpha: 0.045 + rng() * 0.055,
        warmth: rng(),
      });
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderFrame = (now: number, singleFrameOnly: boolean) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = singleFrameOnly ? 0 : Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      const px = parallaxRef.current.x;
      const py = parallaxRef.current.y;

      // 1. Clarão dinâmico de tochas e chamas da cidadela
      const flicker =
        0.86 +
        Math.sin(elapsed * 2.7) * 0.06 +
        Math.sin(elapsed * 6.3 + 1.1) * 0.045 +
        Math.sin(elapsed * 13.4) * 0.025;
      const hearthX = width * 0.68 - px * 20;
      const hearthY = height * 0.42 - py * 12;
      const hearthRadius = Math.max(width, height) * 0.46;
      const hearthGrad = ctx.createRadialGradient(
        hearthX,
        hearthY,
        12,
        hearthX,
        hearthY,
        hearthRadius,
      );
      hearthGrad.addColorStop(0, `rgba(255, 166, 68, ${(0.17 * flicker).toFixed(4)})`);
      hearthGrad.addColorStop(0.42, `rgba(218, 96, 28, ${(0.08 * flicker).toFixed(4)})`);
      hearthGrad.addColorStop(1, "rgba(218, 96, 28, 0)");
      ctx.fillStyle = hearthGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Brumas baixas e fumaça quente arrastando-se pela base
      for (const mist of mists) {
        mist.x -= mist.speed * dt;
        if (mist.x + mist.radius < -40) {
          mist.x = width + mist.radius + 40;
        }
        const drawX = mist.x - px * 16;
        const drawY = mist.y - py * 8;
        const grad = ctx.createRadialGradient(drawX, drawY, 4, drawX, drawY, mist.radius);
        const r = Math.round(135 + mist.warmth * 75);
        const g = Math.round(92 + mist.warmth * 42);
        const b = Math.round(62 + mist.warmth * 16);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${mist.alpha.toFixed(4)})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(drawX, drawY, mist.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Cinzas lentas em suspensão
      for (const ash of ashes) {
        ash.x += (ash.vx + Math.sin(elapsed * 0.9 + ash.phase) * 9 - px * 8) * dt;
        ash.y += ash.vy * dt;
        ash.angle += ash.spin * dt;
        if (ash.y > height + 20 || ash.x < -30) {
          resetAsh(ash, width, height, rng, false);
        }
        ctx.save();
        ctx.translate(ash.x, ash.y);
        ctx.rotate(ash.angle);
        ctx.fillStyle = `rgba(214, 198, 174, ${ash.alpha.toFixed(3)})`;
        ctx.fillRect(-ash.size * 0.7, -ash.size * 0.35, ash.size * 1.4, ash.size * 0.7);
        ctx.restore();
      }

      // 4. Brasas incandescentes subindo com rastros dourados
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const ember of embers) {
        ember.life += dt;
        const turbulence = Math.sin(elapsed * ember.freq + ember.phase) * 26 * ember.depth;
        ember.x += (ember.vx + turbulence - px * 18 * ember.depth) * dt;
        ember.y += ember.vy * dt;

        if (ember.y < -30 || ember.life >= ember.maxLife || ember.x < -40 || ember.x > width + 40) {
          resetEmber(ember, width, height, rng, false);
        }

        const lifeRatio = ember.life / ember.maxLife;
        const envelope =
          lifeRatio < 0.14
            ? lifeRatio / 0.14
            : lifeRatio > 0.72
              ? Math.max(0, (1 - lifeRatio) / 0.28)
              : 1;
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * (ember.freq * 3.1) + ember.phase);
        const alpha = Math.max(0, Math.min(1, ember.alpha * envelope * pulse));
        if (alpha <= 0.02) continue;

        // Halo quente
        const glowRadius = ember.size * 4.4;
        const glow = ctx.createRadialGradient(
          ember.x,
          ember.y,
          0,
          ember.x,
          ember.y,
          glowRadius,
        );
        glow.addColorStop(0, `hsla(${ember.hue + 14}, 100%, 84%, ${(alpha * 0.95).toFixed(3)})`);
        glow.addColorStop(0.35, `hsla(${ember.hue}, 98%, 56%, ${(alpha * 0.55).toFixed(3)})`);
        glow.addColorStop(1, `hsla(${ember.hue - 8}, 90%, 42%, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Rastro cinemático para brasas em primeiro plano
        if (ember.depth > 0.72) {
          ctx.strokeStyle = `hsla(${ember.hue + 8}, 100%, 72%, ${(alpha * 0.58).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, ember.size * 0.55);
          ctx.beginPath();
          ctx.moveTo(ember.x, ember.y);
          ctx.lineTo(ember.x - ember.vx * 0.06, ember.y - ember.vy * 0.075);
          ctx.stroke();
        }
      }
      ctx.restore();

      if (!singleFrameOnly && !document.hidden) {
        rafId = requestAnimationFrame((ts) => {
          renderFrame(ts, false);
        });
      }
    };

    const startLoop = () => {
      cancelAnimationFrame(rafId);
      lastTime = performance.now();
      if (!budget.enableMotion) {
        renderFrame(lastTime, true);
        return;
      }
      if (!document.hidden) {
        rafId = requestAnimationFrame((ts) => {
          renderFrame(ts, false);
        });
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else {
        startLoop();
      }
    };

    globalThis.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", handleVisibility);
    startLoop();

    return () => {
      cancelAnimationFrame(rafId);
      globalThis.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [graphicsQuality, reducedMotion, parallaxRef]);

  return <canvas ref={canvasRef} className={styles.atmosphereCanvas} aria-hidden="true" />;
}
