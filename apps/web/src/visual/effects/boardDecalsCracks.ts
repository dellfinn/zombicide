import { fnv1a32 } from "./boardDecalsLayout";

function unitHash(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000;
}

function strokeCrackSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nx: number,
  ny: number,
  width: number,
  fade: number,
): void {
  ctx.strokeStyle = `rgba(68, 72, 78, ${(0.22 * fade).toFixed(3)})`;
  ctx.lineWidth = Math.max(1, width * fade + 1.1);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x + 1.1, y + 1.1);
  ctx.lineTo(nx + 1.1, ny + 1.1);
  ctx.stroke();
  ctx.strokeStyle = `rgba(9, 10, 12, ${(0.92 * fade).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.9, width * fade);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(nx, ny);
  ctx.stroke();
}

export function drawCrackBranch(params: {
  readonly ctx: CanvasRenderingContext2D;
  readonly center: number;
  readonly size: number;
  readonly seed: number;
  readonly startX: number;
  readonly startY: number;
  readonly angle: number;
  readonly length: number;
  readonly width: number;
  readonly depth: number;
  readonly branchKey: string;
}): void {
  const { ctx, center, size, seed, startX, startY, angle, length, width, depth, branchKey } =
    params;
  const segments = 5;
  let x = startX;
  let y = startY;
  let curAng = angle;
  for (let s = 0; s < segments; s++) {
    const segLen = (length / segments) * (0.75 + unitHash(`${branchKey}:l:${s}`, seed) * 0.5);
    curAng += (unitHash(`${branchKey}:da:${s}`, seed) - 0.5) * 0.58;
    const nx = x + Math.cos(curAng) * segLen;
    const ny = y + Math.sin(curAng) * segLen;
    if (Math.hypot(nx - center, ny - center) > size * 0.44) break;
    strokeCrackSegment(ctx, x, y, nx, ny, width, Math.max(0.15, 1 - s / segments));
    if (depth > 0 && s >= 1 && s <= 3 && unitHash(`${branchKey}:sp:${s}`, seed) > 0.42) {
      const forkSign = unitHash(`${branchKey}:fs:${s}`, seed) > 0.5 ? 1 : -1;
      const forkAngle = curAng + forkSign * (0.45 + unitHash(`${branchKey}:fa:${s}`, seed) * 0.45);
      drawCrackBranch({
        ctx,
        center,
        size,
        seed,
        startX: nx,
        startY: ny,
        angle: forkAngle,
        length: length * 0.52,
        width: width * 0.62,
        depth: depth - 1,
        branchKey: `${branchKey}:f${s}`,
      });
    }
    x = nx;
    y = ny;
  }
}
