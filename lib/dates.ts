// Session-02 feedback: dates always use Syrian (Levantine) month names and
// Western digits (1, 2, 3 …). Hand-rolled instead of Intl because Hermes'
// bundled ICU data falls back to Egyptian month names for Arabic locales.
export const SYRIAN_MONTHS = [
  'كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران',
  'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول',
] as const

export function formatDateAr(
  input: string | Date,
  style: 'full' | 'monthYear' | 'dayMonth' = 'full',
): string {
  const d = input instanceof Date ? input : new Date(input)
  if (isNaN(d.getTime())) return String(input)
  const day   = d.getDate()
  const month = SYRIAN_MONTHS[d.getMonth()]
  const year  = d.getFullYear()
  if (style === 'monthYear') return `${month} ${year}`
  if (style === 'dayMonth')  return `${day} ${month}`
  return `${day} ${month} ${year}`
}
