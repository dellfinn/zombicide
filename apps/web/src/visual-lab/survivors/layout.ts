export function formationOffset(index: number, count: number): [number,number] {
  if (count <= 1) return [0,0]
  const angle = index * 2 * Math.PI / count
  const r = 0.55 / Math.sin(Math.PI / count)
  return [Math.cos(angle)*r,Math.sin(angle)*r]
}
