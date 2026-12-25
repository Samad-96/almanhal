import { supabase } from './supabase'

export interface Task { task_id: string; title: string; due_date: string; notes: string | null; done_at: string | null; hives: { label: string } | null }

/** null = the table does not exist yet (docs/migrations/2026-12-24_assistant.sql) */
export async function loadTasks(range?: { from: string; to: string }): Promise<Task[] | null> {
  let q = supabase.from('tasks').select('task_id, title, due_date, notes, done_at, hives(label)').order('due_date')
  q = range ? q.gte('due_date', range.from).lte('due_date', range.to) : q.is('done_at', null)
  const { data, error } = await q
  if (error) {
    if (['PGRST205', '42P01'].includes(error.code)) return null
    throw new Error(error.message)
  }
  return data as unknown as Task[]
}
export async function setDone(id: string, done: boolean) {
  const { error } = await supabase.from('tasks').update({ done_at: done ? new Date().toISOString() : null }).eq('task_id', id)
  if (error) throw new Error(error.message)
}
