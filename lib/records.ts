// Every record type: its table, its form, and how it reads in a list.
import type { Option } from '../components/fields'

type Row = Record<string, any>
export type FieldSpec = {
  /** Hidden together with this optional column */
  needs?: string
} & (
  | { k: string; type: 'date' | 'text' | 'long' | 'phone'; label: string; required?: boolean; placeholder?: string }
  | { k: string; type: 'number'; label: string; required?: boolean; unit?: string; decimals?: boolean; asText?: boolean }
  | { k: string; type: 'one'; label: string; required?: boolean; options: Option[]; as?: 'number' | 'boolean' }
  | { k: string; type: 'flags'; label: string; required?: boolean; options: Option[] } // one yes/no column per option
  | { k: string; type: 'sum'; label: string; of: [string, string]; unit: string }
  | { k: 'quantity'; type: 'quantity'; label: string } // its unit follows the kind of expense
  | { k: 'unit'; type: 'unit'; label: string }
  | { k: 'each'; type: 'each'; label: string }         // price of one, shown only
)

export interface RecordSpec {
  table: string; pk: string; param: string; date: string
  owner: 'hive' | 'apiary'
  title: string; list: string
  icon: 'clipboard-outline' | 'medkit-outline' | 'cash-outline' | 'water-outline' | 'car-outline' | 'home-outline'
  fields: FieldSpec[]
  /** Column that may still be missing in the database (see docs/migrations) */
  optionalColumn?: string
  line(r: Row): string
  total?(rows: Row[]): string
}

const o = (x: Record<string, string>): Option[] => Object.entries(x).map(([value, label]) => ({ value, label }))
const num = (n: unknown) => Number(n ?? 0).toLocaleString('en-US')
const join = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' · ')
const notes: FieldSpec = { k: 'notes', type: 'long', label: 'ملاحظات' }
const date = (k: string, label = 'التاريخ'): FieldSpec => ({ k, type: 'date', label, required: true })

export const HEALTH    = { 5: 'ممتازة', 4: 'جيدة', 3: 'وسط', 2: 'ضعيفة' } as Record<string, string>
export const STORES    = { full: 'ممتلئة', partial: 'متوسطة', low: 'منخفضة', empty: 'فارغة' } as Record<string, string>
export const STRENGTH  = { strong: 'قوية', medium: 'متوسطة', weak: 'ضعيفة' } as Record<string, string>
export const VARROA    = { 1: 'خفيفة', 2: 'متوسطة', 3: 'كثيرة' } as Record<string, string>
export const METHOD    = { strip: 'شرائط', spray: 'رش', dribble: 'تقطير', feed: 'تغذية', other: 'أخرى' } as Record<string, string>
export const CATEGORY  = { queen: 'ملكة', swarm_buy: 'طرود', box: 'صندوق', frames_wax: 'إطارات وشمع', wax: 'شمع', tools: 'أدوات', feeding: 'تغذية' } as Record<string, string>
export const UNIT      = { queen: 'ملكة', swarm: 'طرد', box: 'صندوق', frame: 'برواز', kg: 'كغ', sheet: 'لوح', piece: 'قطعة', liter: 'لتر' } as Record<string, string>
export const UNITS_OF  = { queen: ['queen'], swarm_buy: ['swarm'], box: ['box'], frames_wax: ['frame'], wax: ['kg', 'sheet'], tools: ['piece'], feeding: ['kg', 'liter'] } as Record<string, string[]>
/** The chosen unit, or the usual one when the kind of expense was changed. */
export const unitFor = (category: unknown, unit: unknown): string | null => {
  const allowed = UNITS_OF[String(category)] ?? []
  return allowed.includes(String(unit)) ? String(unit) : allowed[0] ?? null
}
const bought = (r: Row) => {
  const name = CATEGORY[r.category] ?? r.category
  if (r.quantity == null) return name
  return ['queen', 'swarm', 'box', 'piece'].includes(r.unit) ? `${name} × ${num(r.quantity)}` : `${name} ${num(r.quantity)} ${UNIT[r.unit] ?? ''}`.trim()
}
export const TRANSPORT = { car: 'سيارة', public: 'مواصلات', walk: 'مشياً' } as Record<string, string>
export const PURPOSE   = { purpose_inspection: 'فحص الخلايا', purpose_treatment: 'علاج', purpose_harvest: 'حصاد', purpose_other: 'أخرى' } as Record<string, string>
export const QUALITY   = { premium: 'ممتاز', good: 'جيد', average: 'متوسط' } as Record<string, string>

export const RECORDS = {
  inspection: {
    table: 'inspections', pk: 'inspection_id', param: 'inspectionId', date: 'check_date', owner: 'hive', title: 'فحص', list: 'فحوصات', icon: 'clipboard-outline',
    fields: [
      date('check_date'),
      { k: 'overall_health', type: 'one', label: 'الحالة', options: [5, 4, 3, 2].map(n => ({ value: String(n), label: HEALTH[n] })), as: 'number' },
      { k: 'queen_seen', type: 'one', label: 'هل رأيت الملكة؟', options: [{ value: 'true', label: 'نعم' }, { value: 'false', label: 'لا' }], as: 'boolean' },
      { k: 'brood_pattern', type: 'number', label: 'براويز الحضنة', unit: 'برواز', asText: true },
      { k: 'honey_stores', type: 'one', label: 'مخزون العسل', options: o(STORES) },
      { k: 'population_strength', type: 'one', label: 'قوة الخلية', options: o(STRENGTH) },
      { k: 'varroa_count', type: 'one', label: 'الفاروا', options: o(VARROA), as: 'number' },
      notes,
    ],
    line: r => join(HEALTH[r.overall_health === 1 ? 2 : r.overall_health], r.queen_seen === false && 'لم تُرَ الملكة', /^\d+$/.test(r.brood_pattern ?? '') && `حضنة ${r.brood_pattern}`, r.varroa_count && `فاروا ${VARROA[r.varroa_count] ?? r.varroa_count}`, r.notes),
  },
  treatment: {
    table: 'health_treatments', pk: 'treatment_id', param: 'treatmentId', date: 'treated_at', owner: 'hive', title: 'علاج', list: 'علاجات', icon: 'medkit-outline',
    fields: [
      date('treated_at'),
      { k: 'product_name', type: 'text', label: 'الدواء', required: true, placeholder: 'اسم الدواء كما على العبوة' },
      { k: 'dosage', type: 'text', label: 'الجرعة', placeholder: 'مثال: 5 مل' },
      { k: 'method', type: 'one', label: 'الطريقة', options: o(METHOD) },
      { k: 'duration_days', type: 'number', label: 'المدة', unit: 'يوم' },
      { k: 'cost', type: 'number', label: 'التكلفة', unit: 'ل.س' },
      notes,
    ],
    line: r => join(r.product_name, r.dosage, METHOD[r.method], r.cost && `${num(r.cost)} ل.س`),
  },
  expense: {
    table: 'hive_expenses', pk: 'expense_id', param: 'expenseId', date: 'expense_date', owner: 'hive', title: 'مصروف', list: 'مصاريف', icon: 'cash-outline', optionalColumn: 'quantity',
    fields: [
      date('expense_date'),
      { k: 'category', type: 'one', label: 'النوع', required: true, options: o(CATEGORY) },
      { k: 'quantity', type: 'quantity', label: 'الكمية', needs: 'quantity' },
      { k: 'unit', type: 'unit', label: 'الوحدة', needs: 'quantity' },
      { k: 'amount', type: 'number', label: 'المبلغ كله', unit: 'ل.س', required: true },
      { k: 'each', type: 'each', label: 'سعر الواحدة', needs: 'quantity' },
      notes,
    ],
    line: r => join(`${num(r.amount)} ل.س`, bought(r), r.notes),
    total: a => `${num(a.reduce((t, r) => t + Number(r.amount ?? 0), 0))} ل.س`,
  },
  harvest: {
    table: 'harvests', pk: 'harvest_id', param: 'harvestId', date: 'harvest_date', owner: 'apiary', title: 'حصاد', list: 'الحصاد', icon: 'water-outline', optionalColumn: 'quality',
    fields: [
      date('harvest_date'),
      { k: 'kg_total', type: 'number', label: 'الكمية', unit: 'كغ', required: true, decimals: true },
      { k: 'price_per_kg', type: 'number', label: 'سعر الكيلو', unit: 'ل.س' },
      { k: 'value', type: 'sum', label: 'القيمة', of: ['kg_total', 'price_per_kg'], unit: 'ل.س' },
      { k: 'quality', type: 'one', label: 'الجودة', options: o(QUALITY) },
      notes,
    ],
    line: r => join(`${num(r.kg_total)} كغ`, r.price_per_kg && `${num(r.kg_total * r.price_per_kg)} ل.س`, QUALITY[r.quality], r.notes),
    total: a => `${num(a.reduce((t, r) => t + Number(r.kg_total ?? 0), 0))} كغ`,
  },
  visit: {
    table: 'visit_logs', pk: 'visit_id', param: 'visitId', date: 'visit_date', owner: 'apiary', title: 'زيارة المنحل', list: 'زيارات', icon: 'car-outline',
    fields: [
      date('visit_date'),
      { k: 'purpose', type: 'flags', label: 'الغرض', required: true, options: o(PURPOSE) },
      { k: 'transport_mode', type: 'one', label: 'التنقل', options: o(TRANSPORT) },
      { k: 'transport_cost', type: 'number', label: 'تكلفة التنقل', unit: 'ل.س' },
      { k: 'supply_cost', type: 'number', label: 'سكر، ماء ومستلزمات', unit: 'ل.س' },
      { k: 'distance_km', type: 'number', label: 'المسافة', unit: 'كم', decimals: true },
      notes,
    ],
    line: r => join(Object.keys(PURPOSE).filter(p => r[p]).map(p => PURPOSE[p]).join('، ') || TRANSPORT[r.transport_mode], (r.transport_cost || r.supply_cost) && `${num(Number(r.transport_cost ?? 0) + Number(r.supply_cost ?? 0))} ل.س`, r.notes),
    total: a => `${num(a.reduce((t, r) => t + Number(r.transport_cost ?? 0) + Number(r.supply_cost ?? 0), 0))} ل.س`,
  },
  rent: {
    table: 'host_payments', pk: 'payment_id', param: 'paymentId', date: 'paid_on', owner: 'apiary', title: 'أجار الأرض', list: 'أجار الأرض', icon: 'home-outline',
    fields: [
      date('paid_on', 'تاريخ الدفع'),
      { k: 'amount', type: 'number', label: 'المبلغ', unit: 'ل.س', required: true },
      { k: 'period_from', type: 'date', label: 'يغطي من' },
      { k: 'period_to', type: 'date', label: 'إلى' },
      notes,
    ],
    line: r => join(`${num(r.amount)} ل.س`, r.notes),
    total: a => `${num(a.reduce((t, r) => t + Number(r.amount ?? 0), 0))} ل.س`,
  },
} satisfies Record<string, RecordSpec>

export type Kind = keyof typeof RECORDS
export const spec = (kind: Kind): RecordSpec => RECORDS[kind]

/** Form values are strings (or a list for flags); null = nothing chosen. */
export type Values = Record<string, string | string[] | null>

export function emptyValues(s: RecordSpec, today: string): Values {
  return Object.fromEntries(s.fields.map(f => [f.k, f.type === 'date' && f.required ? today : f.type === 'flags' ? [] : f.type === 'one' ? null : '']))
}

export function toValues(s: RecordSpec, row: Row): Values {
  return Object.fromEntries(s.fields.map(f => {
    const v = row[f.k]
    if (f.type === 'flags') return [f.k, f.options.filter(x => row[x.value]).map(x => x.value)]
    if (f.type === 'one') {
      const text = f.k === 'overall_health' && v === 1 ? '2' : v == null ? null : String(v) // legacy 1 = ضعيفة
      return [f.k, f.options.some(x => x.value === text) ? text : null]
    }
    if (f.type === 'number' && f.asText && !/^\d+$/.test(v ?? '')) return [f.k, ''] // legacy words
    return [f.k, v == null ? '' : String(v)]
  }))
}

export const missing = (s: RecordSpec, v: Values) =>
  s.fields.filter(f => 'required' in f && f.required && !(Array.isArray(v[f.k]) ? v[f.k]!.length : String(v[f.k] ?? '').trim())).map(f => f.k)

export function toRow(s: RecordSpec, v: Values): Row {
  const row: Row = {}
  for (const f of s.fields) {
    const x = v[f.k]
    if (f.type === 'sum' || f.type === 'each') continue
    if (f.type === 'quantity') { row.quantity = Number(x) > 0 ? Number(x) : null; continue }
    if (f.type === 'unit') { row.unit = Number(v.quantity) > 0 ? unitFor(v.category, x) : null; continue }
    if (f.type === 'flags') { for (const opt of f.options) row[opt.value] = (x as string[]).includes(opt.value); continue }
    const text = String(x ?? '').trim()
    row[f.k] = !text ? null
      : f.type === 'number' ? (f.asText ? text : Number(text))
      : f.type === 'one' && f.as === 'number' ? Number(text)
      : f.type === 'one' && f.as === 'boolean' ? text === 'true'
      : text
  }
  return row
}
