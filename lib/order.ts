// How the hives stand in a place (table hive_positions, see docs/migrations/2026-12-25_new_design.sql).
import { supabase } from './supabase'

/** Rows from top to bottom, each from right to left, as hive ids. null = the table does not exist yet. */
export async function loadOrder(apiaryId: string): Promise<string[][] | null> {
  const { data, error } = await supabase.from('hive_positions').select('hive_id, row_no, col_no').eq('apiary_id', apiaryId).order('row_no').order('col_no')
  if (error) {
    if (['PGRST205', '42P01'].includes(error.code)) return null
    throw new Error(error.message)
  }
  const rows = new Map<number, string[]>()
  for (const p of data) rows.set(p.row_no, [...(rows.get(p.row_no) ?? []), p.hive_id])
  return [...rows.values()]
}

export async function saveOrder(apiaryId: string, userId: string, rows: string[][]): Promise<void> {
  const all = rows.flatMap((r, row_no) => r.map((hive_id, col_no) => ({ apiary_id: apiaryId, hive_id, user_id: userId, row_no, col_no })))
  if (!all.length) return
  // First the new places, then the leftovers: a lost connection never empties the picture
  const up = await supabase.from('hive_positions').upsert(all, { onConflict: 'apiary_id,hive_id' })
  if (up.error) throw new Error(up.error.message)
  const old = await supabase.from('hive_positions').delete().eq('apiary_id', apiaryId).not('hive_id', 'in', `(${all.map(x => x.hive_id).join(',')})`)
  if (old.error) throw new Error(old.error.message)
}
