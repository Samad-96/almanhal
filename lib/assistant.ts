// Talks to رفيق on the server (supabase/functions/assistant).
import { FunctionRegion } from '@supabase/supabase-js'
import { supabase } from './supabase'

export interface Proposal { proposal_id: string; kind: string; summary: string }
export interface Answer { heard: string | null; reply: string; proposals: Proposal[] }

async function call(body: Record<string, unknown>): Promise<any> {
  const { data, error } = await supabase.functions.invoke('assistant', { body, region: FunctionRegion.EuCentral1 })
  if (!error) return data
  const said = await (error as any).context?.json?.().catch(() => null)
  throw new Error(said?.error ?? 'لا أستطيع الوصول إلى رفيق الآن. تحقّق من الإنترنت.')
}
export const chat    = (m: { text: string } | { audio: string }): Promise<Answer> => call({ action: 'chat', ...m })
export const confirm = (proposal_id: string) => call({ action: 'confirm', proposal_id })
export const reject  = (proposal_id: string) => call({ action: 'reject', proposal_id })

let there = false
/** His button appears only once the server side is switched on. */
export async function isThere(): Promise<boolean> {
  if (there) return true
  const [table, fn] = await Promise.all([
    supabase.from('assistant_messages').select('message_id').limit(1),
    supabase.functions.invoke('assistant', { body: { action: 'hello' } }), // answers 400 when it is there, 404 when not
  ])
  there = !table.error && (fn.error as any)?.context?.status === 400
  return there
}
