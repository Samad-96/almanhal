import type { Content, Model } from '../gemini.ts'
import { PRIMARY_KEY, type Row, type Store } from '../store.ts'

/** In-memory store with made-up data. */
export function memoryStore(data: Record<string, Row[]>): Store & { data: Record<string, Row[]>; failInsert?: string } {
  let n = 0
  const match = (r: Row, where: Row) => Object.entries(where).every(([k, v]) => (r[k] ?? null) === v)
  return {
    data,
    async list(table, q) {
      return (data[table] ?? [])
        .filter(r => match(r, q.eq ?? {}))
        .filter(r => Object.entries(q.gte ?? {}).every(([k, v]) => r[k] >= v))
        .filter(r => Object.entries(q.lte ?? {}).every(([k, v]) => r[k] <= v))
        .map((r, i) => ({ r, i }))
        .sort((a, b) => String(b.r[q.order] ?? '').localeCompare(String(a.r[q.order] ?? '')) || b.i - a.i)
        .map(x => ({ ...x.r })).slice(0, q.limit ?? Infinity)
    },
    async insert(table, row) {
      if (this.failInsert === table) throw new Error('insert failed')
      const full = { [PRIMARY_KEY[table]]: `new-${++n}`, created_at: new Date(Date.UTC(2026, 4, 20, 8, 0, n)).toISOString(), ...(table === 'assistant_proposals' ? { status: 'pending' } : {}), ...row }
      ;(data[table] ??= []).push(full)
      return { ...full }
    },
    async update(table, where, values) {
      const hit = (data[table] ?? []).filter(r => match(r, where))
      hit.forEach(r => Object.assign(r, values))
      return hit.map(r => ({ ...r }))
    },
    async remove(table, where) {
      const hit = (data[table] ?? []).filter(r => match(r, where))
      data[table] = (data[table] ?? []).filter(r => !hit.includes(r))
      return hit
    },
  }
}

/** Stands in for the AI: answers with the given steps, one per request. */
export function scriptedModel(steps: (Row[] | string)[]): Model & { calls: { system: string; contents: Content[] }[] } {
  const calls: { system: string; contents: Content[] }[] = []
  return {
    calls,
    async generate(system, contents) {
      calls.push({ system, contents: structuredClone(contents) })
      const s = steps.shift()
      if (s === undefined) throw new Error('the script has no more steps')
      return { role: 'model', parts: typeof s === 'string' ? [{ text: s }] : s }
    },
  }
}

export const call = (name: string, args: Row) => ({ functionCall: { name, args } })
export const DAY = '2026-05-20'

export function sample() {
  return memoryStore({
    apiaries: [
      { apiary_id: 'a1', name: 'الغاب', season_start: '2026-04-01', season_end: null },
      { apiary_id: 'a0', name: 'الساحل', season_start: '2025-10-01', season_end: '2026-03-20' },
    ],
    hives: [
      { hive_id: 'h33', apiary_id: 'a1', label: '33', status: 'active' },
      { hive_id: 'h7',  apiary_id: 'a1', label: '7',  status: 'active' },
      { hive_id: 'h51', apiary_id: 'a1', label: '51', status: 'active' },
      { hive_id: 'h9',  apiary_id: 'a1', label: '9',  status: 'dead' },
      { hive_id: 'h12', apiary_id: 'a1', label: '12', status: 'active' },
      { hive_id: 'old7', apiary_id: 'a0', label: '7', status: 'sold' },
    ],
    inspections: [
      { inspection_id: 'i1', hive_id: 'h33', check_date: '2026-05-18', overall_health: 2, queen_seen: false },
      { inspection_id: 'i0', hive_id: 'h33', check_date: '2026-04-10', overall_health: 5, queen_seen: true },
      { inspection_id: 'i2', hive_id: 'h7',  check_date: '2026-05-01', overall_health: 4, queen_seen: true },
      { inspection_id: 'i3', hive_id: 'h12', check_date: '2026-05-10', overall_health: 4, queen_seen: true },
    ],
  })
}
