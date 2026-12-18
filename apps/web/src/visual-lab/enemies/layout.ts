export function formation(count: number) {
  const n = Number.isSafeInteger(count) && count > 0 ? count : 0
  const columns = Math.min(n, Math.ceil(Math.sqrt(n * 1.5)))
  const rows = n ? Math.ceil(n / columns) : 0
  const scale = Math.min(1, 3 / columns, 2 / rows)
  const offsets = Array.from({length:n}, (_,i) => {
    const row = Math.floor(i / columns)
    const size = Math.min(columns, n - row * columns)
    return [(i % columns - (size - 1)/2)*scale, (row - (rows - 1)/2)*scale] as const
  })
  return { offsets, scale }
}
