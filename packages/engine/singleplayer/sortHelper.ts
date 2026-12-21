/**
 * Pure, deterministic, non-mutating stable sort compatible with ES2022
 * (avoids Array.prototype.sort mutation and ES2023-only Array.prototype.toSorted).
 */
export function sortImmutable<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  const result = [...items];
  for (let i = 1; i < result.length; i += 1) {
    const current = result[i];
    let j = i - 1;
    while (j >= 0 && compare(result[j], current) > 0) {
      result[j + 1] = result[j];
      j -= 1;
    }
    result[j + 1] = current;
  }
  return result;
}
