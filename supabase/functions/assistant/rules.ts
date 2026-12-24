// What needs attention. Plain rules, no AI: the assistant may only repeat these.

import type { Row } from './store.ts'

/** Same limit as the apiary screen. To be confirmed with dad. */
export const LATE_DAYS = 10

export interface DueItem {
  apiary_id:   string
  hive:        string
  reasons:     string[]
  days_since_inspection: number | null
}

export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(now)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000)
}

export function isActiveApiary(a: Row, day: string): boolean {
  return !a.season_end || a.season_end >= day
}

/** Newest inspection per hive. */
export function latestInspections(inspections: Row[]): Map<string, Row> {
  const latest = new Map<string, Row>()
  const key = (i: Row) => `${i.check_date}|${i.created_at ?? ''}`
  for (const i of inspections) {
    const seen = latest.get(i.hive_id)
    if (!seen || key(i) > key(seen)) latest.set(i.hive_id, i)
  }
  return latest
}

export function dueHives(apiaries: Row[], hives: Row[], inspections: Row[], day: string): DueItem[] {
  const active = new Set(apiaries.filter(a => isActiveApiary(a, day)).map(a => a.apiary_id))
  const latest = latestInspections(inspections)
  const items: (DueItem & { urgency: number })[] = []

  for (const h of hives) {
    if (h.status !== 'active' || !active.has(h.apiary_id)) continue
    const i = latest.get(h.hive_id)
    const days = i ? daysBetween(i.check_date, day) : null
    const reasons: string[] = []
    let urgency = 0
    if (i?.overall_health != null && i.overall_health <= 2) { reasons.push('ضعيفة في آخر فحص'); urgency += 100 }
    if (i?.queen_seen === false)                            { reasons.push('لم تُرَ الملكة في آخر فحص'); urgency += 80 }
    if (i?.varroa_count === 3)                              { reasons.push('فاروا كثيرة في آخر فحص'); urgency += 60 }
    if (days === null)                                      { reasons.push('لم تُفحص بعد'); urgency += 30 }
    else if (days > LATE_DAYS)                              { reasons.push(`آخر فحص قبل ${days} يوماً`); urgency += Math.min(days, 50) }
    if (reasons.length) items.push({ apiary_id: h.apiary_id, hive: h.label, reasons, days_since_inspection: days, urgency })
  }
  return items
    .sort((a, b) => b.urgency - a.urgency || a.hive.localeCompare(b.hive, 'en', { numeric: true }))
    .map(({ urgency: _, ...item }) => item)
}
