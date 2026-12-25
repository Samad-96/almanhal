// What needs attention, for the start screen and the honeycomb.
// Same rules as the assistant's server (supabase/functions/assistant/rules.ts).

import { days as daysText } from './arabic'

/** To be confirmed with dad. */
export const LATE_DAYS = 10

export interface Inspection {
  check_date:     string
  created_at?:    string
  overall_health: number | null
  queen_seen:     boolean | null
  brood_pattern:  string | null
  honey_stores:   string | null
  varroa_count:   number | null
}

export interface Hive {
  hive_id:   string
  apiary_id: string
  label:     string
  status:    string
  last:      Inspection | null
}

/** problem = something is wrong · late = not checked for too long · fair = وسط · good · off = not active */
export type State = 'problem' | 'late' | 'fair' | 'good' | 'off'

export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function daysAgo(date: string, today = todayISO()): number {
  return Math.round((Date.parse(today) - Date.parse(date.slice(0, 10))) / 86_400_000)
}

export function newest(inspections: Inspection[]): Inspection | null {
  const key = (i: Inspection) => `${i.check_date}|${i.created_at ?? ''}`
  return inspections.reduce<Inspection | null>((a, b) => (!a || key(b) > key(a) ? b : a), null)
}

export function reasons(h: Hive, today = todayISO()): string[] {
  if (h.status !== 'active') return []
  if (!h.last) return ['لم تُفحص بعد']
  const list: string[] = []
  if (h.last.overall_health != null && h.last.overall_health <= 2) list.push('ضعيفة')
  if (h.last.queen_seen === false) list.push('لم تُرَ الملكة')
  if (h.last.varroa_count === 3) list.push('فاروا كثيرة')
  const days = daysAgo(h.last.check_date, today)
  if (days > LATE_DAYS) list.push(`آخر فحص قبل ${daysText(days)}`)
  return list
}

export function stateOf(h: Hive, today = todayISO()): State {
  if (h.status !== 'active') return 'off'
  if (!h.last) return 'late'
  if ((h.last.overall_health ?? 9) <= 2 || h.last.queen_seen === false || h.last.varroa_count === 3) return 'problem'
  if (daysAgo(h.last.check_date, today) > LATE_DAYS) return 'late'
  return h.last.overall_health === 3 ? 'fair' : 'good'
}

function urgency(h: Hive, today: string): number {
  if (!h.last) return 30
  const days = daysAgo(h.last.check_date, today)
  return ((h.last.overall_health ?? 9) <= 2 ? 100 : 0) + (h.last.queen_seen === false ? 80 : 0)
    + (h.last.varroa_count === 3 ? 60 : 0) + (days > LATE_DAYS ? Math.min(days, 50) : 0)
}

export const byLabel = (a: Hive, b: Hive) => a.label.localeCompare(b.label, 'en', { numeric: true })

/** Hives that need attention, most urgent first. */
export function dueHives(hives: Hive[], today = todayISO()): Hive[] {
  return hives.filter(h => reasons(h, today).length > 0)
    .sort((a, b) => urgency(b, today) - urgency(a, today) || byLabel(a, b))
}
