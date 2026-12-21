export type Interval1D = readonly [number, number];

function sortIntervalsAsc(intervals: readonly Interval1D[]): Interval1D[] {
  const sorted: Interval1D[] = [];
  for (const item of intervals) {
    let idx = sorted.length;
    while (idx > 0 && sorted[idx - 1][0] > item[0]) idx -= 1;
    sorted.splice(idx, 0, item);
  }
  return sorted;
}

export function mergeIntervals1D(intervals: readonly Interval1D[], eps = 1e-4): Interval1D[] {
  if (intervals.length === 0) return [];
  const sorted = sortIntervalsAsc(intervals);
  const merged: [number, number][] = [[sorted[0][0], sorted[0][1]]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged.at(-1);
    if (last && cur[0] <= last[1] + eps) {
      if (cur[1] > last[1]) last[1] = cur[1];
    } else {
      merged.push([cur[0], cur[1]]);
    }
  }
  return merged;
}

export function intersectIntervals1D(
  a: readonly Interval1D[],
  b: readonly Interval1D[],
  minLen = 0.05,
): Interval1D[] {
  const out: Interval1D[] = [];
  for (const [a0, a1] of a) {
    for (const [b0, b1] of b) {
      const lo = Math.max(a0, b0);
      const hi = Math.min(a1, b1);
      if (hi - lo > minLen) out.push([lo, hi]);
    }
  }
  return mergeIntervals1D(out);
}

export function subtractIntervals1D(
  base: readonly Interval1D[],
  cut: readonly Interval1D[],
  minLen = 0.05,
): Interval1D[] {
  let result: Interval1D[] = [...base];
  for (const [c0, c1] of cut) {
    const next: Interval1D[] = [];
    for (const [b0, b1] of result) {
      if (c1 <= b0 + 1e-5 || c0 >= b1 - 1e-5) {
        next.push([b0, b1]);
      } else {
        if (c0 - b0 > minLen) next.push([b0, c0]);
        if (b1 - c1 > minLen) next.push([c1, b1]);
      }
    }
    result = next;
  }
  return result;
}
