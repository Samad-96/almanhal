/** Arabic counting: count(3, 'يوم', 'يومان', 'أيام', 'يوماً') → "3 أيام" */
export function count(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one
  if (n === 2) return two
  const r = n % 100
  return `${n.toLocaleString('en-US')} ${n === 0 || (r >= 3 && r <= 10) ? few : r >= 11 ? many : one}`
}
export const days  = (n: number) => count(n, 'يوم', 'يومين', 'أيام', 'يوماً')
export const hives = (n: number) => count(n, 'خلية واحدة', 'خليتان', 'خلايا', 'خلية')
export const visits = (n: number) => count(n, 'زيارة واحدة', 'زيارتان', 'زيارات', 'زيارة')
