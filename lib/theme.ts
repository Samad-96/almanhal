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

// ─── New design (vault: work/prototype-5, work/screen-map.md) ────────────────
// Warm paper, near-black, honey only for the main action. Built for gloves and
// sunlight: text 18, labels 15 at least, main buttons 72 high.
export const kit = {
  paper: '#FAF9F5', card: '#FFFFFF', alt: '#F0EFE9',
  ink:   '#111310', ink2: '#3A3D36', onDark: '#E3E2DC',
  honey: '#F59E0B',
  ok:    '#14532D', okBg:   '#DCFCE7',
  warn:  '#78350F', warnBg: '#FEF3C7',
  bad:   '#7F1D1D', badBg:  '#FEE2E2', red: '#B91C1C', green: '#15803D',
}

export const font = {
  medium: 'IBMPlexSansArabic_500Medium',
  semi:   'IBMPlexSansArabic_600SemiBold',
  bold:   'IBMPlexSansArabic_700Bold',
}

// Colour AND symbol (Ionicons name), never colour alone
export const hiveLook = {
  problem: { bg: kit.red,    fg: '#FFFFFF', mark: 'alert', label: 'مشكلة' },
  late:    { bg: kit.warnBg, fg: kit.warn,  mark: 'time', label: 'فحص متأخر' },
  fair:    { bg: kit.honey,  fg: kit.ink,   mark: 'remove', label: 'وسط' },
  good:    { bg: '#FFFFFF',  fg: kit.ok,    mark: 'checkmark', label: 'جيدة' },
  off:     { bg: '#D9D7CD',  fg: kit.ink,   mark: 'close', label: 'غير نشطة' },
} as const

// Status badge colours for hive status
export const hiveStatusCls: Record<string, { bg: string; text: string; label: string }> = {
  active:  { bg: colors.green[100],  text: colors.green[700],  label: 'نشطة'   },
  dead:    { bg: colors.red[100],    text: colors.red[600],    label: 'ميتة'   },
  sold:    { bg: colors.gray[100],   text: colors.gray[700],   label: 'مباعة'  },
  merged:  { bg: colors.blue[100],   text: colors.blue[700],   label: 'مدمجة'  },
}

// Origin badge colours
export const hiveOriginCls: Record<string, { bg: string; text: string; label: string }> = {
  swarm:   { bg: colors.amber[100],  text: colors.amber[600],  label: 'طرد'   },
  bought:  { bg: colors.blue[100],   text: colors.blue[700],   label: 'مشترى' },
  split:   { bg: colors.purple[100], text: colors.purple[700], label: 'تقسيم' },
  unknown: { bg: colors.gray[100],   text: colors.gray[500],   label: '—'     },
}
