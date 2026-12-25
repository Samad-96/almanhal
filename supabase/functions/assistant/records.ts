// The records the assistant may prepare, in the exact format the app's forms save.
// Everything the AI sends is checked here before the user sees it.

import type { Row } from './store.ts'
import { daysBetween, isActiveApiary } from './rules.ts'

type Field =
  | { type: 'enum'; values: Record<string, string>; required?: boolean; label: string }
  | { type: 'number'; min: number; max: number; integer?: boolean; unit?: string; required?: boolean; label: string }
  | { type: 'boolean'; label: string; required?: boolean }
  | { type: 'text'; required?: boolean; label: string }
  | { type: 'date'; required?: boolean; future?: boolean; label: string }

interface RecordSpec {
  table:  string
  label:  string
  target: 'hive' | 'apiary' | 'optional'
  fields: Record<string, Field>
}

const notes: Field = { type: 'text', label: 'ملاحظات' }
const money = (label: string, required = false): Field =>
  ({ type: 'number', min: 1, max: 1e11, unit: 'ل.س', label, required })

export const RECORDS: Record<string, RecordSpec> = {
  inspection: { table: 'inspections', label: 'فحص', target: 'hive', fields: {
    check_date:          { type: 'date', label: 'التاريخ', required: true },
    overall_health:      { type: 'enum', label: 'الحالة', values: { 5: 'ممتازة', 4: 'جيدة', 3: 'وسط', 2: 'ضعيفة' } },
    queen_seen:          { type: 'boolean', label: 'الملكة موجودة' },
    brood_pattern:       { type: 'number', label: 'براويز الحضنة', min: 0, max: 40, integer: true },
    honey_stores:        { type: 'enum', label: 'مخزون العسل', values: { full: 'ممتلئة', partial: 'متوسطة', low: 'منخفضة', empty: 'فارغة' } },
    population_strength: { type: 'enum', label: 'القوة', values: { strong: 'قوية', medium: 'متوسطة', weak: 'ضعيفة' } },
    varroa_count:        { type: 'enum', label: 'الفاروا', values: { 1: 'خفيفة', 2: 'متوسطة', 3: 'كثيرة' } },
    notes } },
  treatment: { table: 'health_treatments', label: 'علاج', target: 'hive', fields: {
    treated_at:    { type: 'date', label: 'التاريخ', required: true },
    product_name:  { type: 'text', label: 'الدواء', required: true },
    dosage:        { type: 'text', label: 'الجرعة' },
    method:        { type: 'enum', label: 'الطريقة', values: { strip: 'شرائط', spray: 'رش', dribble: 'تقطير', feed: 'تغذية', other: 'أخرى' } },
    duration_days: { type: 'number', label: 'المدة', unit: 'يوم', min: 1, max: 365, integer: true },
    cost:          money('التكلفة'),
    notes } },
  expense: { table: 'hive_expenses', label: 'مصروف خلية', target: 'hive', fields: {
    expense_date: { type: 'date', label: 'التاريخ', required: true },
    category:     { type: 'enum', label: 'النوع', required: true, values: { queen: 'ملكة', swarm_buy: 'طرود', box: 'صندوق', frames_wax: 'إطارات وشمع', wax: 'شمع', tools: 'أدوات', feeding: 'تغذية' } },
    quantity:     { type: 'number', label: 'الكمية', min: 0.1, max: 100000 },
    unit:         { type: 'enum', label: 'الوحدة', values: { queen: 'ملكة', swarm: 'طرد', box: 'صندوق', frame: 'برواز', kg: 'كغ', sheet: 'لوح', piece: 'قطعة', liter: 'لتر' } },
    amount:       money('المبلغ كله', true),
    notes } },
  harvest: { table: 'harvests', label: 'حصاد', target: 'apiary', fields: {
    harvest_date: { type: 'date', label: 'التاريخ', required: true },
    kg_total:     { type: 'number', label: 'الكمية', unit: 'كغ', min: 0.1, max: 100000, required: true },
    price_per_kg: money('سعر الكيلو'),
    notes } },
  visit: { table: 'visit_logs', label: 'زيارة المنحل', target: 'apiary', fields: {
    visit_date:         { type: 'date', label: 'التاريخ', required: true },
    transport_mode:     { type: 'enum', label: 'التنقل', values: { car: 'سيارة', public: 'مواصلات', walk: 'مشياً' } },
    purpose_inspection: { type: 'boolean', label: 'فحص الخلايا' },
    purpose_treatment:  { type: 'boolean', label: 'علاج' },
    purpose_harvest:    { type: 'boolean', label: 'حصاد' },
    purpose_other:      { type: 'boolean', label: 'غرض آخر' },
    transport_cost:     money('تكلفة التنقل'),
    supply_cost:        money('تكلفة المستلزمات (سكر، ماء)'),
    distance_km:        { type: 'number', label: 'المسافة', unit: 'كم', min: 0, max: 5000 },
    notes } },
  host_payment: { table: 'host_payments', label: 'دفعة لصاحب الأرض', target: 'apiary', fields: {
    paid_on:     { type: 'date', label: 'التاريخ', required: true },
    amount:      money('المبلغ', true),
    period_from: { type: 'date', label: 'من', future: true },
    period_to:   { type: 'date', label: 'إلى', future: true },
    notes } },
  task: { table: 'tasks', label: 'مهمة', target: 'optional', fields: {
    title:    { type: 'text', label: 'المهمة', required: true },
    due_date: { type: 'date', label: 'الموعد', required: true, future: true },
    notes } },
}

export interface Context { apiaries: Row[]; hives: Row[]; day: string }

export class InputError extends Error {}

const DIGITS = '٠١٢٣٤٥٦٧٨٩'
const normLabel = (s: unknown) => String(s ?? '')
  .replace(/خلية\s*/g, '').replace(/[٠-٩]/g, d => String(DIGITS.indexOf(d))).trim().toLowerCase()

export function findHive(ctx: Context, label: unknown, apiaryId?: unknown): Row {
  const n = normLabel(label)
  if (!n) throw new InputError('Hive number is missing. Ask the user which hive.')
  let found = ctx.hives.filter(h => normLabel(h.label) === n && (!apiaryId || h.apiary_id === apiaryId))
  // The same number can exist in an old and a current place
  if (found.length > 1) {
    const active = new Set(ctx.apiaries.filter(a => isActiveApiary(a, ctx.day)).map(a => a.apiary_id))
    const current = found.filter(h => h.status === 'active' && active.has(h.apiary_id))
    if (current.length) found = current
  }
  if (found.length === 0) throw new InputError(`No hive "${n}" exists. Do not invent it; tell the user.`)
  if (found.length > 1) {
    const where = found.map(h => `${ctx.apiaries.find(a => a.apiary_id === h.apiary_id)?.name} (apiary_id ${h.apiary_id})`)
    throw new InputError(`Hive "${n}" exists in several apiaries: ${where.join('; ')}. Ask the user which one.`)
  }
  return found[0]
}

export function findApiary(ctx: Context, apiaryId?: unknown): Row {
  if (apiaryId) {
    const a = ctx.apiaries.find(x => x.apiary_id === apiaryId)
    if (!a) throw new InputError('Unknown apiary_id. Use one from get_overview.')
    return a
  }
  const active = ctx.apiaries.filter(a => isActiveApiary(a, ctx.day))
  if (active.length === 1) return active[0]
  throw new InputError(active.length ? 'Several apiaries are active. Ask the user which one.' : 'No active apiary. Ask the user which one.')
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)

function checkField(name: string, f: Field, v: unknown, day: string): { value: unknown; text: string } {
  switch (f.type) {
    case 'enum': {
      const key = String(v)
      if (!Object.hasOwn(f.values, key)) throw new InputError(`${name}: use one of ${Object.keys(f.values).join(', ')}.`)
      return { value: /^\d+$/.test(key) ? Number(key) : key, text: f.values[key] }
    }
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
      if (!Number.isFinite(n) || n < f.min || n > f.max) throw new InputError(`${name}: must be a number from ${f.min} to ${f.max}.`)
      if (f.integer && !Number.isInteger(n)) throw new InputError(`${name}: must be a whole number.`)
      return { value: n, text: n.toLocaleString('en-US') + (f.unit ? ` ${f.unit}` : '') }
    }
    case 'boolean':
      if (typeof v !== 'boolean') throw new InputError(`${name}: must be true or false.`)
      return { value: v, text: v ? 'نعم' : 'لا' }
    case 'date': {
      const s = String(v)
      if (!isDate(s)) throw new InputError(`${name}: must be a real date as YYYY-MM-DD.`)
      if (!f.future && s > day) throw new InputError(`${name}: ${s} is in the future (today is ${day}).`)
      if (daysBetween(s, day) > 3650 || daysBetween(day, s) > 3650) throw new InputError(`${name}: ${s} is too far away.`)
      return { value: s, text: s }
    }
    case 'text': {
      const s = String(v).trim()
      if (s.length > 1000) throw new InputError(`${name}: too long.`)
      return { value: s, text: s }
    }
  }
}

export interface Prepared { kind: string; row: Row; summary: string }

/** Checks an AI suggestion and turns it into a database row plus a readable summary. */
export function prepareRecord(ctx: Context, kind: unknown, data: unknown): Prepared {
  const spec = Object.hasOwn(RECORDS, String(kind)) ? RECORDS[String(kind)] : null
  if (!spec) throw new InputError(`Unknown kind. Use one of ${Object.keys(RECORDS).join(', ')}.`)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InputError('data must be an object.')
  const input = data as Row

  const unknown = Object.keys(input).filter(k => !Object.hasOwn(spec.fields, k) && k !== 'hive' && k !== 'apiary_id')
  if (unknown.length) throw new InputError(`Unknown fields: ${unknown.join(', ')}. Allowed: ${Object.keys(spec.fields).join(', ')}.`)

  const row: Row = {}
  let title = spec.label
  const wantsHive = spec.target === 'hive' || (spec.target === 'optional' && input.hive != null)
  if (wantsHive) {
    const h = findHive(ctx, input.hive, input.apiary_id)
    row.hive_id = h.hive_id
    row.apiary_id = h.apiary_id
    title += ` · خلية ${h.label}`
  } else if (spec.target === 'apiary' || input.apiary_id) {
    row.apiary_id = findApiary(ctx, input.apiary_id).apiary_id
  }
  const place = ctx.apiaries.find(a => a.apiary_id === row.apiary_id)
  if (place) title += ` · ${place.name}`

  const lines = [title]
  for (const [name, f] of Object.entries(spec.fields)) {
    const v = input[name]
    if (v === undefined || v === null || v === '') {
      if (f.required) throw new InputError(`${name} is missing. Ask the user for it.`)
      continue
    }
    const { value, text } = checkField(name, f, v, ctx.day)
    // The app stores the number of brood frames as text
    row[name] = name === 'brood_pattern' ? String(value) : value
    lines.push(`${f.label}: ${text}`)
  }
  if (lines.length === 2 && kind === 'inspection') throw new InputError('The inspection has no findings. Ask what the user saw.')
  if (kind === 'visit') for (const p of ['inspection', 'treatment', 'harvest', 'other']) row[`purpose_${p}`] ??= false
  return { kind: String(kind), row, summary: lines.join('\n') }
}

/** Field list for the AI, generated so it can never differ from the checks above. */
export function describeRecords(): string {
  return Object.entries(RECORDS).map(([kind, spec]) => {
    const target = spec.target === 'hive' ? 'hive* (number as spoken), apiary_id'
      : spec.target === 'apiary' ? 'apiary_id (optional if only one is active)' : 'hive, apiary_id'
    const fields = Object.entries(spec.fields).map(([n, f]) => {
      const t = f.type === 'enum' ? Object.entries(f.values).map(([k, v]) => `${k}=${v}`).join('|') : f.type
      return `${n}${f.required ? '*' : ''} (${t}${f.type === 'number' && f.unit ? ` ${f.unit}` : ''})`
    })
    return `${kind} [${spec.label}]: ${target}, ${fields.join(', ')}`
  }).join('\n')
}
