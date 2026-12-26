// What the app may ask for: chat, or decide about a prepared record.

import type { Model } from './gemini.ts'
import type { Row, Store } from './store.ts'
import { think, transcribe } from './agent.ts'
import { loadSession } from './tools.ts'
import { RECORDS } from './records.ts'

const HISTORY = 20
const MESSAGES_PER_DAY = 200            // protects the AI bill
const MAX_TEXT = 4000
const MAX_AUDIO = 14_000_000            // base64 characters, about 10 MB
const AUDIO_TYPES = ['audio/mp4', 'audio/m4a', 'audio/aac', 'audio/mpeg', 'audio/wav', 'audio/ogg']
const UNCLEAR = '[غير واضح]'

export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export interface Deps { store: Store; userId: string; model: Model; name: string; day: string; now: Date }

export async function handle(body: Row, d: Deps): Promise<Row> {
  switch (body?.action) {
    case 'chat':    return chat(body, d)
    case 'confirm': return confirm(body, d)
    case 'reject':  return reject(body, d)
    default: throw new RequestError(400, 'unknown action')
  }
}

async function chat(body: Row, d: Deps): Promise<Row> {
  const since = new Date(d.now.getTime() - 86_400_000).toISOString()
  const recent = await d.store.list('assistant_messages', { eq: { user_id: d.userId, role: 'user' }, gte: { created_at: since }, order: 'created_at', limit: MESSAGES_PER_DAY })
  if (recent.length >= MESSAGES_PER_DAY) throw new RequestError(429, 'وصلت إلى حد الرسائل لهذا اليوم.')

  let text = typeof body.text === 'string' ? body.text.trim() : ''
  if (body.audio) {
    const type = String(body.mime_type ?? 'audio/mp4')
    if (typeof body.audio !== 'string' || body.audio.length > MAX_AUDIO) throw new RequestError(413, 'التسجيل طويل جداً.')
    if (!AUDIO_TYPES.includes(type)) throw new RequestError(400, 'unsupported audio type')
    text = await transcribe(d.model, body.audio, type)
    if (!text || text.includes(UNCLEAR)) return { heard: null, reply: 'لم أفهم التسجيل. أعد الكلام من فضلك.', proposals: [] }
  }
  if (!text) throw new RequestError(400, 'text or audio is required')
  if (text.length > MAX_TEXT) throw new RequestError(413, 'الرسالة طويلة جداً.')

  const [session, history] = await Promise.all([
    loadSession(d.store, d.userId, d.day, d.now),
    d.store.list('assistant_messages', { eq: { user_id: d.userId }, order: 'created_at', limit: HISTORY }),
  ])
  // Stored first, so the user's words survive if the AI fails
  await d.store.insert('assistant_messages', { user_id: d.userId, role: 'user', content: text })
  const reply = await think(d.model, session, d.name, history.reverse(), text)
  await d.store.insert('assistant_messages', { user_id: d.userId, role: 'assistant', content: reply })
  return { heard: body.audio ? text : null, reply, proposals: session.proposals }
}

const decided = (d: Deps) => ({ decided_at: d.now.toISOString() })
const mine = (body: Row, d: Deps, status: string) => {
  if (typeof body.proposal_id !== 'string') throw new RequestError(400, 'proposal_id is required')
  return { proposal_id: body.proposal_id, user_id: d.userId, status }
}

async function confirm(body: Row, d: Deps): Promise<Row> {
  // Claiming it first means a double tap can never save the same record twice
  const [p] = await d.store.update('assistant_proposals', mine(body, d, 'pending'), { status: 'saving' })
  if (!p) throw new RequestError(409, 'هذا السجل محفوظ أو مُلغى من قبل.')
  const spec = Object.hasOwn(RECORDS, p.kind) ? RECORDS[p.kind] : null
  try {
    if (!spec) throw new Error(`unknown kind ${p.kind}`)
    await d.store.insert(spec.table, { ...p.payload, user_id: d.userId })
  } catch (e) {
    await d.store.update('assistant_proposals', mine(body, d, 'saving'), { status: 'pending' })
    throw e
  }
  await d.store.update('assistant_proposals', mine(body, d, 'saving'), { status: 'saved', ...decided(d) })
  return { saved: true, summary: p.summary }
}

async function reject(body: Row, d: Deps): Promise<Row> {
  const [p] = await d.store.update('assistant_proposals', mine(body, d, 'pending'), { status: 'rejected', ...decided(d) })
  if (!p) throw new RequestError(409, 'هذا السجل محفوظ أو مُلغى من قبل.')
  return { rejected: true }
}
