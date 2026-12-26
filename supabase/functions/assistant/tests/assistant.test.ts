// Run: node --experimental-strip-types --test supabase/functions/assistant/tests/assistant.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { gemini } from '../gemini.ts'
import { type Deps, handle } from '../handler.ts'
import { describeRecords, InputError, prepareRecord } from '../records.ts'
import { dueHives, today } from '../rules.ts'
import { supabaseStore } from '../store.ts'
import { loadSession, runTool, TOOLS } from '../tools.ts'
import { call, DAY, memoryStore, sample, scriptedModel } from './fakes.ts'

const deps = (store: any, model: any = scriptedModel([])): Deps =>
  ({ store, model, userId: 'dad', name: 'رفيق', day: DAY, now: new Date(`${DAY}T09:00:00Z`) })
const ctx = (s = sample()) => ({ apiaries: s.data.apiaries, hives: s.data.hives, day: DAY })
const rejects = (kind: string, data: any, why: RegExp) =>
  assert.throws(() => prepareRecord(ctx(), kind, data), (e: any) => e instanceof InputError && why.test(e.message))

// ── What needs attention ────────────────────────────────────────────────────

test('due hives: weak first, then late and never inspected; dead and old places ignored', () => {
  const s = sample()
  const due = dueHives(s.data.apiaries, s.data.hives, s.data.inspections, DAY)
  assert.deepEqual(due.map(d => d.hive), ['33', '51', '7'])       // 12 is exactly 10 days: not late yet
  assert.deepEqual(due[0].reasons, ['ضعيفة في آخر فحص', 'لم تُرَ الملكة في آخر فحص'])
  assert.equal(due[2].days_since_inspection, 19)
})

test('the day follows Damascus, not the server', () => {
  assert.equal(today(new Date('2026-05-19T22:30:00Z')), '2026-05-20')
})

// ── Checking what the AI sends ──────────────────────────────────────────────

test('an inspection becomes exactly what the app form saves', () => {
  const p = prepareRecord(ctx(), 'inspection', { hive: 'خلية ٣٣', check_date: DAY, overall_health: '4', queen_seen: true, brood_pattern: 9, varroa_count: 1 })
  assert.deepEqual(p.row, { hive_id: 'h33', apiary_id: 'a1', check_date: DAY, overall_health: 4, queen_seen: true, brood_pattern: '9', varroa_count: 1 })
  assert.match(p.summary, /فحص · خلية 33 · الغاب/)
  assert.match(p.summary, /الحالة: جيدة/)
})

test('a number used in an old and the current place means the current one', () => {
  assert.equal(prepareRecord(ctx(), 'expense', { hive: '7', expense_date: DAY, category: 'feeding', amount: 200000 }).row.hive_id, 'h7')
})

test('wrong input is refused', () => {
  rejects('inspection', { hive: '99', check_date: DAY, overall_health: 4 }, /No hive "99"/)
  rejects('inspection', { check_date: DAY, overall_health: 4 }, /Hive number is missing/)
  rejects('inspection', { hive: '33', check_date: DAY }, /no findings/)
  rejects('inspection', { hive: '33', check_date: '2026-06-01', overall_health: 4 }, /future/)
  rejects('inspection', { hive: '33', check_date: '2026-02-30', overall_health: 4 }, /real date/)
  rejects('inspection', { hive: '33', check_date: DAY, overall_health: 1 }, /use one of/)
  rejects('inspection', { hive: '33', check_date: DAY, overall_health: 4, user_id: 'x' }, /Unknown fields: user_id/)
  rejects('expense', { hive: '33', expense_date: DAY, category: 'feeding' }, /amount is missing/)
  rejects('expense', { hive: '33', expense_date: DAY, category: 'constructor', amount: 5 }, /use one of/)
  rejects('expense', { hive: '33', expense_date: DAY, category: 'feeding', amount: -5 }, /number from/)
  rejects('toString', {}, /Unknown kind/)
  rejects('harvest', { harvest_date: DAY, kg_total: 'كثير' }, /number from/)
})

test('two active places: the assistant has to ask', () => {
  const s = sample(); s.data.apiaries[1].season_end = null
  assert.throws(() => prepareRecord(ctx(s), 'harvest', { harvest_date: DAY, kg_total: 20 }), /Several apiaries/)
})

test('visits always carry all purposes, tasks may lie in the future', () => {
  const v = prepareRecord(ctx(), 'visit', { visit_date: DAY, purpose_inspection: true, supply_cost: 200000 }).row
  assert.equal(v.purpose_harvest, false); assert.equal(v.apiary_id, 'a1')
  assert.equal(prepareRecord(ctx(), 'task', { title: 'نقل الخلايا', due_date: '2026-06-10' }).row.due_date, '2026-06-10')
})

// ── Tools ───────────────────────────────────────────────────────────────────

test('no tool can save, change or delete a record', async () => {
  assert.deepEqual(Object.keys(TOOLS), ['get_overview', 'list_hives', 'get_hive', 'get_costs', 'propose_record', 'remember', 'forget'])
  const store = sample(), before = structuredClone(store.data)
  const s = await loadSession(store, 'dad', DAY)
  await runTool(s, 'propose_record', { kind: 'expense', data: JSON.stringify({ hive: '33', expense_date: DAY, category: 'feeding', amount: 200000 }) })
  const { assistant_proposals, ...rest } = store.data
  assert.deepEqual(rest, before); assert.equal(assistant_proposals.length, 1)
})

test('costs are exact and a move of many hives counts once', async () => {
  const store = sample()
  Object.assign(store.data, {
    visit_logs: [{ visit_id: 1, apiary_id: 'a1', visit_date: '2026-05-02', transport_cost: 150000, supply_cost: 80000 }, { visit_id: 2, apiary_id: 'a1', visit_date: '2026-03-01', transport_cost: 999 }],
    hive_expenses: [{ expense_id: 1, apiary_id: 'a1', expense_date: '2026-05-03', category: 'feeding', amount: 60000 }],
    transit_logs: ['h33', 'h7', 'h51'].map((h, i) => ({ transit_id: i, hive_id: h, from_apiary_id: 'a0', to_apiary_id: 'a1', moved_at: '2026-04-01', driver_cost: 500000 })),
    harvests: [{ harvest_id: 1, apiary_id: 'a1', harvest_date: '2026-05-10', kg_total: 20, price_per_kg: 45000 }],
  })
  const s = await loadSession(store, 'dad', DAY)
  const r: any = await runTool(s, 'get_costs', { from: '2026-04-01', to: DAY })
  assert.equal(r.total_costs, 150000 + 80000 + 60000 + 500000)
  assert.equal(r.harvest_value, 900000)
  const old: any = await runTool(s, 'get_costs', { from: '2026-04-01', to: DAY, apiary_id: 'a0' })
  assert.equal(old.total_costs, 0)
})

test('memory: remember, see it next time, forget', async () => {
  const store = sample()
  await handle({ action: 'chat', text: 'خلية 33 عصبية' }, deps(store, scriptedModel([[call('remember', { note: 'الخلية عصبية', hive: '33' })], 'سأتذكر ذلك.'])))
  const next = scriptedModel(['أهلاً'])
  await handle({ action: 'chat', text: 'مرحبا' }, deps(store, next))
  assert.match(next.calls[0].system, /\(خلية 33\) الخلية عصبية/)
  const s = await loadSession(store, 'dad', DAY)
  await runTool(s, 'forget', { memory_id: s.memories[0].memory_id })
  assert.equal(store.data.assistant_memory.length, 0)
})

// ── Conversation ────────────────────────────────────────────────────────────

test('chat: a mistake by the AI is corrected, the record waits for the button', async () => {
  const store = sample()
  const model = scriptedModel([
    [call('propose_record', { kind: 'inspection', data: '{"hive":"33","check_date":"2026-05-20","overall_health":9}' })],
    [call('propose_record', { kind: 'inspection', data: '{"hive":"33","check_date":"2026-05-20","overall_health":4}' }),
     call('propose_record', { kind: 'inspection', data: '{"hive":"7","check_date":"2026-05-20","overall_health":5}' })],
    'جهّزت فحصين. راجعهما واضغط حفظ.',
  ])
  const r = await handle({ action: 'chat', text: 'خلية 33 جيدة وخلية 7 ممتازة' }, deps(store, model))
  assert.equal(r.proposals.length, 2)
  assert.match(model.calls[1].contents.at(-1)!.parts[0].functionResponse.response.result.error, /use one of/)
  assert.equal(store.data.inspections.length, 4)                    // nothing saved yet

  const id = r.proposals[0].proposal_id
  await handle({ action: 'confirm', proposal_id: id }, deps(store))
  assert.equal(store.data.inspections.length, 5)
  assert.equal(store.data.inspections.at(-1)!.user_id, 'dad')
  await assert.rejects(handle({ action: 'confirm', proposal_id: id }, deps(store)), { status: 409 })
  assert.equal(store.data.inspections.length, 5)                    // double tap saves once

  await handle({ action: 'reject', proposal_id: r.proposals[1].proposal_id }, deps(store))
  await assert.rejects(handle({ action: 'confirm', proposal_id: r.proposals[1].proposal_id }, deps(store)), { status: 409 })
})

test('someone else cannot confirm a record, and a failed save can be retried', async () => {
  const store = sample()
  const { proposals: [p] } = await handle({ action: 'chat', text: 'x' }, deps(store, scriptedModel([[call('propose_record', { kind: 'harvest', data: { harvest_date: DAY, kg_total: 20 } })], 'جاهز'])))
  await assert.rejects(handle({ action: 'confirm', proposal_id: p.proposal_id }, { ...deps(store), userId: 'stranger' }), { status: 409 })
  store.failInsert = 'harvests'
  await assert.rejects(handle({ action: 'confirm', proposal_id: p.proposal_id }, deps(store)), /insert failed/)
  store.failInsert = undefined
  assert.equal((await handle({ action: 'confirm', proposal_id: p.proposal_id }, deps(store))).saved, true)
  assert.equal(store.data.harvests.length, 1)
})

test('voice: transcribed first, unclear speech changes nothing', async () => {
  const store = sample()
  const r = await handle({ action: 'chat', audio: 'AAAA' }, deps(store, scriptedModel(['كيف الخلية 33', [call('get_hive', { hive: '33' })], 'ضعيفة ولم تُرَ الملكة.'])))
  assert.equal(r.heard, 'كيف الخلية 33')
  assert.equal(store.data.assistant_messages.length, 2)
  const u = await handle({ action: 'chat', audio: 'AAAA' }, deps(store, scriptedModel(['[غير واضح]'])))
  assert.equal(u.heard, null); assert.equal(store.data.assistant_messages.length, 2)
  await assert.rejects(handle({ action: 'chat', audio: 'AAAA', mime_type: 'text/html' }, deps(store)), { status: 400 })
})

test('history is sent in order, a loop ends, a full day is refused, words survive an AI failure', async () => {
  const store = sample()
  await handle({ action: 'chat', text: 'أول' }, deps(store, scriptedModel(['رد أول'])))
  const m = scriptedModel(['رد ثان'])
  await handle({ action: 'chat', text: 'ثان' }, deps(store, m))
  assert.deepEqual(m.calls[0].contents.map(c => [c.role, c.parts[0].text]), [['user', 'أول'], ['model', 'رد أول'], ['user', 'ثان']])

  const loop = await handle({ action: 'chat', text: 'x' }, deps(store, scriptedModel(Array(20).fill([call('get_overview', {})]))))
  assert.match(loop.reply, /لم أستطع/)
  await assert.rejects(handle({ action: 'chat', text: 'مهم' }, deps(store, scriptedModel([]))))
  assert.equal(store.data.assistant_messages.at(-1)!.content, 'مهم')

  for (let i = 0; i < 200; i++) await store.insert('assistant_messages', { user_id: 'dad', role: 'user', content: 'x', created_at: `${DAY}T07:00:00.000Z` })
  await assert.rejects(handle({ action: 'chat', text: 'x' }, deps(store)), { status: 429 })
})

// ── The real connectors, without network ────────────────────────────────────

test('Supabase: reads past 1000 rows and reports errors', async () => {
  const seen: URL[] = []
  const all = Array.from({ length: 1500 }, (_, i) => ({ inspection_id: i }))
  const client = createClient('https://example.test', 'key', { auth: { persistSession: false }, global: { fetch: (async (u: any) => {
    const url = new URL(u.url ?? u); seen.push(url)
    if (url.pathname.endsWith('/hives')) return new Response(JSON.stringify({ message: 'no access' }), { status: 403 })
    const o = Number(url.searchParams.get('offset') ?? 0), l = Number(url.searchParams.get('limit'))
    return new Response(JSON.stringify(all.slice(o, o + l)), { headers: { 'Content-Type': 'application/json' } })
  }) as any } })
  const store = supabaseStore(client)
  assert.equal((await store.list('inspections', { eq: { hive_id: 'h', user_id: null }, order: 'check_date' })).length, 1500)
  assert.equal(seen.length, 2)
  assert.equal(seen[0].searchParams.get('user_id'), 'is.null')
  await assert.rejects(store.list('hives', { order: 'label' }), /no access/)
  await assert.rejects(store.remove('hives', {}), /condition/)
})

test('Gemini: key in the header, not in the address; blocked answers are errors', async () => {
  let url = '', headers: any
  const ok = gemini('secret', ['m'], (async (u: any, i: any) => { url = u; headers = i.headers; return Response.json({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }) }) as any)
  assert.equal((await ok.generate('s', [])).parts[0].text, 'hi')
  assert.ok(!url.includes('secret')); assert.equal(headers['x-goog-api-key'], 'secret')
  await assert.rejects(gemini('k', ['m'], (async () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } })) as any).generate('s', []), /SAFETY/)
})

test('the field list for the AI names every kind', () => {
  for (const k of ['inspection', 'treatment', 'expense', 'harvest', 'visit', 'host_payment', 'task']) assert.match(describeRecords(), new RegExp(`^${k} `, 'm'))
  assert.ok(memoryStore({}))
})

test('an overloaded AI is tried again, then replaced, then reported as busy', async () => {
  const { gemini, BusyError } = await import('../gemini.ts')
  const run = async (statuses: number[]) => {
    const asked: string[] = []
    const fake = (async (url: string) => {
      asked.push(url.match(/models\/([^:]+)/)![1])
      const status = statuses.shift()!
      return new Response(JSON.stringify(status === 200 ? { candidates: [{ content: { parts: [{ text: 'ok' }] } }] } : {}), { status })
    }) as unknown as typeof fetch
    const model = gemini('k', ['big', 'small'], fake, 0)
    return { asked, model }
  }
  let r = await run([503, 200]); await r.model.generate('', []); assert.deepEqual(r.asked, ['big', 'big'])
  r = await run([503, 429, 200, 200]); await r.model.generate('', []); await r.model.generate('', []); assert.deepEqual(r.asked, ['big', 'big', 'small', 'small'])
  r = await run([503, 503, 503]); await assert.rejects(r.model.generate('', []), BusyError)
  const slow: string[] = []
  const hanging = ((url: string, init: RequestInit) => {
    slow.push(url.match(/models\/([^:]+)/)![1])
    if (slow.length === 3) return Promise.resolve(Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }))
    return new Promise((_, no) => { const keep = setTimeout(() => {}, 1000); init.signal!.addEventListener('abort', () => { clearTimeout(keep); no(init.signal!.reason) }) })
  }) as unknown as typeof fetch
  await gemini('k', ['big', 'small'], hanging, 0, 30).generate('', [])
  assert.deepEqual(slow, ['big', 'big', 'small'])
  r = await run([400]); await assert.rejects(r.model.generate('', []), /Gemini 400/); assert.equal(r.asked.length, 1)
})

// ── Cards that are already open or saved ────────────────────────────────────

const queen = { hive: '33', expense_date: DAY, category: 'queen', amount: 100000 }
const cure  = { hive: '7', treated_at: DAY, product_name: 'فارواتوس', dosage: '23 مل', cost: 100 }
const card  = (kind: string, data: any, more = {}) => call('propose_record', { kind, data: JSON.stringify(data), ...more })
const say   = (store: any, ...steps: any[]) => { const m = scriptedModel([...steps, 'تمام']); return handle({ action: 'chat', text: 'x' }, deps(store, m)).then(r => ({ ...r, m })) }

test("Sam's case: a saved card is known as saved and is not prepared again", async () => {
  const store = sample()
  const first = await say(store, [card('expense', queen)])
  await handle({ action: 'confirm', proposal_id: first.proposals[0].proposal_id }, deps(store))
  // the AI repeats the saved purchase next to the new treatment, once with an extra detail
  const next = await say(store, [card('expense', queen), card('expense', { ...queen, quantity: 1 }), card('treatment', cure)])
  assert.match(next.m.calls[0].system, /محفوظة: مصروف خلية · خلية 33/)
  assert.deepEqual(next.proposals.map((p: any) => p.kind), ['treatment'])
  const results = next.m.calls[1].contents.at(-1)!.parts.map((p: any) => p.functionResponse.response.result)
  assert.match(results[0].error, /ALREADY SAVED/); assert.match(results[1].error, /ALREADY SAVED/)
  await handle({ action: 'confirm', proposal_id: next.proposals[0].proposal_id }, deps(store))
  assert.equal(store.data.hive_expenses.length, 1); assert.equal(store.data.health_treatments.length, 1)
})

test('a real second purchase is possible after a yes; another hive or amount never asks', async () => {
  const store = sample()
  const { proposals: [p] } = await say(store, [card('expense', queen)])
  await handle({ action: 'confirm', proposal_id: p.proposal_id }, deps(store))
  assert.equal((await say(store, [card('expense', queen, { again: true })])).proposals.length, 1)
  assert.equal((await say(store, [card('expense', { ...queen, hive: '51' }), card('expense', { ...queen, amount: 90000 })])).proposals.length, 2)
})

test('an open card is not doubled, and a new detail updates it', async () => {
  const store = sample()
  const { product_name, ...rest } = cure
  const { proposals: [p] } = await say(store, [card('treatment', { ...rest, product_name: 'دواء الفاروا' })])
  assert.equal((await say(store, [card('treatment', { ...rest, product_name: 'دواء الفاروا' })])).proposals.length, 0)
  const named = await say(store, [card('treatment', cure, { replaces: p.proposal_id })], [card('treatment', { ...cure, method: 'spray' })])
  assert.equal(store.data.assistant_proposals.length, 1)
  assert.deepEqual(named.proposals.map((x: any) => x.proposal_id), [p.proposal_id])
  assert.match(named.proposals[0].summary, /فارواتوس[^]*الطريقة: رش/)
  await handle({ action: 'confirm', proposal_id: p.proposal_id }, deps(store))
  assert.equal(store.data.health_treatments[0].method, 'spray'); assert.equal(store.data.health_treatments[0].product_name, 'فارواتوس')
})

test('an update never loses details, a decided or foreign card cannot be changed', async () => {
  const store = sample()
  const { proposals: [p] } = await say(store, [card('expense', { ...queen, quantity: 2, notes: 'من أحمد' })])
  await say(store, [card('expense', { ...queen, notes: 'جديد' })], [card('expense', { ...queen, quantity: 2, unit: 'queen' })])
  assert.equal(store.data.assistant_proposals.length, 1)
  assert.equal(store.data.assistant_proposals[0].payload.notes, 'من أحمد')
  // saved in the moment between reading the list and updating the card
  const s = await loadSession(store, 'dad', DAY, new Date(`${DAY}T09:00:00Z`))
  await handle({ action: 'confirm', proposal_id: p.proposal_id }, deps(store))
  const r: any = await runTool(s, 'propose_record', { kind: 'expense', data: { ...queen, amount: 5 }, replaces: p.proposal_id })
  assert.match(r.error, /just decided/); assert.equal(store.data.hive_expenses[0].amount, 100000)
  const other = await loadSession(store, 'stranger', DAY, new Date(`${DAY}T09:00:00Z`))
  assert.equal(other.cards.length, 0)
})

test('cards decided more than a day ago are forgotten, open ones stay', async () => {
  const store = sample()
  const { proposals } = await say(store, [card('expense', queen), card('treatment', cure)])
  await handle({ action: 'confirm', proposal_id: proposals[0].proposal_id }, deps(store))
  const later = await loadSession(store, 'dad', '2026-05-22', new Date('2026-05-22T09:00:00Z'))
  assert.deepEqual(later.cards.map(c => c.kind), ['treatment'])
})
