const pad = (n: number) => String(n).padStart(2, '0')
/** Weeks of a month ('2026-12'), Saturday first; null = a day of another month. */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number)
  const empty = (new Date(y, m - 1, 1).getDay() + 1) % 7, length = new Date(y, m, 0).getDate()
  const cells = [...Array<null>(empty).fill(null), ...Array.from({ length }, (_, i) => `${month}-${pad(i + 1)}`)]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}
