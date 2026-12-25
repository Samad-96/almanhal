// Recordings live on the phone until their inspections are saved, so a missing
// connection, a closed app or an empty battery never costs a whole walk.
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system/legacy'
import { todayISO } from './attention'
import { cleanLabel, combine, type Heard, type HeardHive, parseHeard, type Row, voicePrompt } from './voice'

export interface Part { uri: string; seconds: number; heard: Heard[] | null }
export interface ReviewHive extends HeardHive {
  /** Made on the phone, so saving twice cannot create the inspection twice */
  inspection_id: string
  skip?: boolean
  /** The number is not in this place, and he said: add it */
  create?: boolean
  /** Id of the hive to be added, fixed before the first try */
  hive_id?: string
}
export interface Recording {
  id: string
  apiaryId: string
  /** Set when he recorded one hive only */
  hive?: { id: string; label: string }
  date: string
  parts: Part[]
  review: { hives: ReviewHive[]; rows: Row[] } | null
  done?: boolean
}

const KEY = '@almanhal_recordings'
const OLD_KEY = '@almanhal_voice_queue'
const KEEP_DAYS = 30

export const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
  const r = Math.floor(Math.random() * 16)
  return (c === 'x' ? r : (r & 3) | 8).toString(16)
})

// One change at a time, so two savings never overwrite each other
let queue: Promise<unknown> = Promise.resolve()
function change<T>(fn: (all: Recording[]) => { all: Recording[]; result: T }): Promise<T> {
  const next = queue.catch(() => {}).then(async () => {
    const { all, result } = fn(await read())
    await AsyncStorage.setItem(KEY, JSON.stringify(all))
    return result
  })
  queue = next
  return next
}

async function read(): Promise<Recording[]> {
  const all: Recording[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]')
  // Recordings the old version kept for later
  const old = await AsyncStorage.getItem(OLD_KEY)
  if (old) {
    for (const q of JSON.parse(old)) {
      const id = `old-${q.timestamp}`
      if (!all.some(r => r.id === id)) all.push({ id, apiaryId: q.apiaryId, date: todayISO(new Date(q.timestamp)), parts: [{ uri: q.uri, seconds: 0, heard: null }], review: null })
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(all))
    await AsyncStorage.removeItem(OLD_KEY)
  }
  return all
}

export async function openRecordings(): Promise<Recording[]> {
  await queue.catch(() => {})
  return (await read()).filter(r => !r.done && r.parts.length)
}
export async function getRecording(id: string): Promise<Recording | null> {
  await queue.catch(() => {})
  return (await read()).find(r => r.id === id) ?? null
}
export const update = (id: string, patch: Partial<Recording>) =>
  change(all => { const next = all.map(r => (r.id === id ? { ...r, ...patch } : r)); return { all: next, result: next.find(r => r.id === id)! } })

/** Moves a finished piece out of the temporary folder and remembers it. */
export async function addPart(base: Omit<Recording, 'parts' | 'review'>, tempUri: string, seconds: number): Promise<void> {
  const uri = `${FileSystem.documentDirectory}inspection_${base.id}_${Date.now()}.m4a`
  await FileSystem.moveAsync({ from: tempUri, to: uri })
  await change(all => {
    const part: Part = { uri, seconds, heard: null }
    const found = all.find(r => r.id === base.id)
    return { result: undefined, all: found ? all.map(r => (r === found ? { ...r, parts: [...r.parts, part] } : r)) : [...all, { ...base, parts: [part], review: null }] }
  })
}

export async function discard(id: string): Promise<void> {
  const gone = await change(all => ({ all: all.filter(r => r.id !== id), result: all.find(r => r.id === id) }))
  for (const p of gone?.parts ?? []) await FileSystem.deleteAsync(p.uri, { idempotent: true }).catch(() => {})
}

/** The sound of saved recordings is kept for a month, then removed from the phone. */
export async function tidy(now = Date.now()): Promise<void> {
  for (const r of await read()) if (r.done && now - Date.parse(r.date) > KEEP_DAYS * 86_400_000) await discard(r.id)
}

export class Offline extends Error {}

const URL_ = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? ''}`

async function hear(uri: string, prompt: string): Promise<Heard[]> {
  const data = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 180_000)
  let res: Response, json: any
  try {
    res = await fetch(URL_, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: stop.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ inlineData: { mimeType: 'audio/mp4', data } }, { text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
    })
    json = await res.json()
  } catch { throw new Offline('لا يوجد إنترنت الآن') } finally { clearTimeout(timer) }
  if (!res.ok) throw new Error(res.status === 429 || res.status >= 500 ? 'خدمة التحليل مشغولة الآن. جرّب بعد قليل.' : `لم يعمل التحليل (${res.status}). ${json?.error?.message ?? ''}`)
  const c = json.candidates?.[0]
  const text = (c?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('')
  if (c?.finishReason !== 'STOP' || !text) throw new Error('لم يكتمل التحليل. جرّب مرة أخرى.')
  return parseHeard(text)
}

/** Analyses the pieces that are still missing, one after the other, and prepares the review. */
const running = new Map<string, Promise<Recording>>()
export function analyse(id: string, known: string[], onStep?: (done: number, of: number) => void): Promise<Recording> {
  const job = running.get(id) ?? run(id, known, onStep).finally(() => running.delete(id))
  running.set(id, job)
  return job
}

async function run(id: string, known: string[], onStep?: (done: number, of: number) => void): Promise<Recording> {
  let rec = await getRecording(id)
  if (!rec) throw new Error('التسجيل غير موجود')
  if (rec.review) return rec
  for (let i = 0; i < rec.parts.length; i++) {
    onStep?.(i, rec.parts.length)
    if (rec.parts[i].heard) continue
    const before = rec.parts.slice(0, i).flatMap(p => p.heard ?? []).filter(h => h.type === 'hive')
    const after = before[before.length - 1]?.hive.label
    let heard = await hear(rec.parts[i].uri, voicePrompt({ only: rec.hive?.label, known, after }))
    // One hive was chosen, so everything he said belongs to it
    if (rec.hive) heard = heard.flatMap(h => (h.type === 'hive' ? [{ ...h, hive: { ...h.hive, label: rec!.hive!.label } }] : []))
    rec = await update(id, { parts: rec.parts.map((p, n) => (n === i ? { ...p, heard } : p)) })
  }
  const { hives, rows } = combine(rec.parts.map(p => p.heard ?? []))
  return update(id, { review: { hives: hives.map(h => ({ ...h, label: cleanLabel(h.label), inspection_id: uuid() })), rows } })
}
