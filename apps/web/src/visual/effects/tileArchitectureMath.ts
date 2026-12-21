function cross2D(ux: number, uz: number, vx: number, vz: number): number {
  return ux * vz - uz * vx;
}

export function pointToSegmentDistanceXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-12) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

export function segmentsIntersectXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
  eps = 1e-5,
): boolean {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = cross2D(rX, rZ, sX, sZ);
  const qpX = cx - ax;
  const qpZ = cz - az;

  if (Math.abs(denom) < 1e-9) {
    if (Math.abs(cross2D(qpX, qpZ, rX, rZ)) > eps) return false;
    const rLenSq = rX * rX + rZ * rZ;
    if (rLenSq < 1e-12) return false;
    const t0 = (qpX * rX + qpZ * rZ) / rLenSq;
    const t1 = ((dx - ax) * rX + (dz - az) * rZ) / rLenSq;
    return Math.max(t0, t1) >= -eps && Math.min(t0, t1) <= 1 + eps;
  }
  const t = cross2D(qpX, qpZ, sX, sZ) / denom;
  const u = cross2D(qpX, qpZ, rX, rZ) / denom;
  return t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps;
}

export function segmentCrossesRectInteriorXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  margin = 0.04,
): boolean {
  const iMinX = minX + margin;
  const iMaxX = maxX - margin;
  const iMinZ = minZ + margin;
  const iMaxZ = maxZ - margin;
  if (iMinX >= iMaxX || iMinZ >= iMaxZ) return false;
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [
    [-dx, ax - iMinX],
    [dx, iMaxX - ax],
    [-dz, az - iMinZ],
    [dz, iMaxZ - az],
  ] as const) {
    if (Math.abs(p) < 1e-12) {
      if (q <= 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t1 > t0 + 1e-6;
}
