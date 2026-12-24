// Shared colour palette — mirrors the family-business web app
export const colors = {
  amber:  { 50: '#fffbeb', 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e' },
  gray:   { 50: '#f9fafb', 100: '#f3f4f6', 200: '#e5e7eb', 300: '#d1d5db', 400: '#9ca3af', 500: '#6b7280', 600: '#4b5563', 700: '#374151', 800: '#1f2937', 900: '#111827' },
  green:  { 50: '#f0fdf4', 100: '#dcfce7', 500: '#22c55e', 600: '#16a34a', 700: '#15803d', 800: '#166534' },
  blue:   { 100: '#dbeafe', 600: '#2563eb', 700: '#1d4ed8' },
  purple: { 100: '#f3e8ff', 700: '#7e22ce' },
  red:    { 50: '#fef2f2', 100: '#fee2e2', 500: '#ef4444', 600: '#dc2626', 700: '#b91c1c' },
  white:  '#ffffff',
  black:  '#000000',
}

export const fontSizes = {
  xs: 11,
  sm: 13,
  base: 15,
  lg: 17,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
}

// ─── Redesign 2026-12 (prototype v4): built for gloves, sunlight and dad ─────
// Dark ink on light ground, amber header, big targets. See the vault's
// work/ui-ux-design.md and the UX rules page for the reasoning.
export const ui = {
  ink:       '#1C1917',   // main text, primary buttons
  ink2:      '#44403C',   // secondary text (still ≥ 7:1 on paper)
  paper:     '#FFFBF2',   // screen background
  card:      '#FFFFFF',
  line:      '#E8D9B5',   // borders
  tint:      '#FEF3C7',   // soft amber fill
  amber:     '#F59E0B',
  amberSoft: '#FCD34D',
  amberDeep: '#92400E',
  good:      '#15803D',
  bad:       '#DC2626',
}

// Sizes: nothing under 15, body 18, targets at least 56–64 (gloves).
export const uiSize = {
  label: 15,
  body: 18,
  title: 22,
  header: 28,
  target: 64,
  bigTarget: 80,
  radius: 20,
}

// Hive state shown on tiles: colour AND a symbol (never colour alone).
// 4 ممتازة · 3 جيدة · 2 وسط · 1 ضعيفة · 0 ميتة/غير نشطة · -1 لم تُفحص
export const hiveState: Record<number, { bg: string; fg: string; label: string; mark: string }> = {
  4:  { bg: '#15803D', fg: '#FFFFFF', label: 'ممتازة', mark: '✓✓' },
  3:  { bg: '#84CC16', fg: '#1C1917', label: 'جيدة',   mark: '✓'  },
  2:  { bg: '#FBBF24', fg: '#1C1917', label: 'وسط',    mark: '~'  },
  1:  { bg: '#DC2626', fg: '#FFFFFF', label: 'ضعيفة',  mark: '!'  },
  0:  { bg: '#57534E', fg: '#FFFFFF', label: 'غير نشطة', mark: '✕' },
  [-1]: { bg: '#FFFFFF', fg: '#1C1917', label: 'لم تُفحص', mark: '?' },
}

/** overall_health is stored 5/4/3/2 (legacy 1 = ضعيفة) → tile level 4..1 */
export function healthLevel(overallHealth: number | null | undefined, status?: string): number {
  if (status && status !== 'active') return 0
  if (overallHealth == null) return -1
  if (overallHealth >= 5) return 4
  if (overallHealth === 4) return 3
  if (overallHealth === 3) return 2
  return 1
}

// Status badge colours for hive status
export const hiveStatusCls: Record<string, { bg: string; text: string; label: string }> = {
  active:  { bg: colors.green[100],  text: colors.green[700],  label: 'نشط'   },
  dead:    { bg: colors.red[100],    text: colors.red[600],    label: 'ميت'   },
  sold:    { bg: colors.gray[100],   text: colors.gray[700],   label: 'مباع'  },
  merged:  { bg: colors.blue[100],   text: colors.blue[700],   label: 'مدمج'  },
}

// Origin badge colours
export const hiveOriginCls: Record<string, { bg: string; text: string; label: string }> = {
  swarm:   { bg: colors.amber[100],  text: colors.amber[600],  label: 'طرد'   },
  bought:  { bg: colors.blue[100],   text: colors.blue[700],   label: 'مشترى' },
  split:   { bg: colors.purple[100], text: colors.purple[700], label: 'تقسيم' },
  unknown: { bg: colors.gray[100],   text: colors.gray[500],   label: '—'     },
}
