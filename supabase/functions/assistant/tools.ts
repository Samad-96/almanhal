// The assistant's hands. It can read everything the signed-in user can read,
// keep memory notes, and PREPARE records. It has no tool that saves, changes or
// deletes a record: that happens only in handler.ts after the user confirmed.

import type { Row, Store } from './store.ts'
import { dueHives, isActiveApiary, latestInspections } from './rules.ts'
import { type Context, describeRecords, findApiary, findHive, InputError, prepareRecord } from './records.ts'

export interface Proposal { proposal_id: string; kind: string; summary: string }

export interface Session {
  store:     Store
  userId:    string
  ctx:       Context
  memories:  Row[]
  proposals: Proposal[]
  cards:     Row[]   // open cards and those decided in the last day, newest first
}

export async function loadSession(store: Store, userId: string, day: string, now = new Date()): Promise<Session> {
  const [apiaries, hives, memories, cards] = await Promise.all([
    store.list('apiaries', { order: 'season_start' }),
    store.list('hives', { order: 'created_at' }),
    store.list('assistant_memory', { order: 'created_at', limit: 200 }),
    store.list('assistant_proposals', { eq: { user_id: userId }, order: 'created_at', limit: 40 }),
  ])
  const since = now.getTime() - 86_400_000
  return { store, userId, ctx: { apiaries, hives, day }, memories, proposals: [],
    cards: cards.filter(c => c.status === 'pending' || c.status === 'saving' || Date.parse(c.decided_at) >= since) }
}

const same = (a: unknown, b: unknown) => String(a) === String(b)
/** Every detail of `a` is also in `b`. Notes are free text and do not count. */
const within = (a: Row, b: Row) => Object.keys(a).every(k => k === 'notes' || same(a[k], b[k]))

interface Tool {
  description: string
  parameters:  Row
  run(s: Session, args: Row): Promise<unknown>
}

const str = (description: string) => ({ type: 'STRING', description })
const obj = (properties: Row, required: string[] = []) => ({ type: 'OBJECT', properties, required })
const clean = (r: Row) => Object.fromEntries(Object.entries(r).filter(([k, v]) =>
  v !== null && v !== '' && !['user_id', 'created_at', 'raw_transcript', 'gps_lat', 'gps_lng', 'host_phone'].includes(k)))

const MAX_MEMORIES = 200

export const TOOLS: Record<string, Tool> = {
  get_overview: {
    description: 'All apiary stays with their hives count, open tasks, and the hives that need attention with the reasons. Use it for "what should I do today".',
    parameters: obj({}),
    async run({ store, ctx }) {
      const [inspections, tasks] = await Promise.all([
        store.list('inspections', { order: 'check_date' }),
        store.list('tasks', { eq: { done_at: null }, order: 'due_date' }),
      ])
      return {
        today: ctx.day,
        apiaries: ctx.apiaries.map(a => ({
          apiary_id: a.apiary_id, name: a.name, region: a.region, from: a.season_start, until: a.season_end,
          active: isActiveApiary(a, ctx.day),
          hives: ctx.hives.filter(h => h.apiary_id === a.apiary_id && h.status === 'active').length,
        })),
        needs_attention: dueHives(ctx.apiaries, ctx.hives, inspections, ctx.day),
        open_tasks: tasks.map(clean).reverse(),
      }
    },
  },

  list_hives: {
    description: 'All hives of one apiary with status and latest inspection. Omit apiary_id for the active apiary.',
    parameters: obj({ apiary_id: str('from get_overview') }),
    async run({ store, ctx }, args) {
      const apiary = findApiary(ctx, args.apiary_id)
      const latest = latestInspections(await store.list('inspections', { order: 'check_date' }))
      return { apiary: apiary.name, hives: ctx.hives.filter(h => h.apiary_id === apiary.apiary_id).map(h => {
        const i = latest.get(h.hive_id)
        return { hive: h.label, status: h.status, latest_inspection: i ? clean(i) : null }
      }) }
    },
  },

  get_hive: {
    description: 'Everything about one hive: inspections, treatments, expenses, and memory notes.',
    parameters: obj({ hive: str('hive number, e.g. 33'), apiary_id: str('only if the number exists twice') }, ['hive']),
    async run({ store, ctx, memories }, args) {
      const h = findHive(ctx, args.hive, args.apiary_id)
      const eq = { hive_id: h.hive_id }
      const [inspections, treatments, expenses] = await Promise.all([
        store.list('inspections',       { eq, order: 'check_date',   limit: 15 }),
        store.list('health_treatments', { eq, order: 'treated_at',   limit: 15 }),
        store.list('hive_expenses',     { eq, order: 'expense_date', limit: 15 }),
      ])
      return {
        hive: h.label, status: h.status, origin: h.origin, queen_installed: h.queen_installed,
        apiary: ctx.apiaries.find(a => a.apiary_id === h.apiary_id)?.name,
        inspections: inspections.map(clean), treatments: treatments.map(clean), expenses: expenses.map(clean),
        notes: memories.filter(m => m.hive_id === h.hive_id).map(m => m.content),
      }
    },
  },

  get_costs: {
    description: 'Exact totals in Syrian pounds and harvest in kg for a period. Never add up numbers yourself, use this.',
    parameters: obj({ from: str('YYYY-MM-DD'), to: str('YYYY-MM-DD'), apiary_id: str('omit for all apiaries') }, ['from', 'to']),
    async run({ store, ctx }, { from, to, apiary_id }) {
      if (![from, to].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '')) || from > to) throw new InputError('from and to must be YYYY-MM-DD, from before to.')
      const eq = apiary_id ? { apiary_id: findApiary(ctx, apiary_id).apiary_id } : {}
      const period = (table: string, col: string) => store.list(table, { eq, gte: { [col]: from }, lte: { [col]: to }, order: col })
      const [visits, treatments, expenses, rent, harvests, moves] = await Promise.all([
        period('visit_logs', 'visit_date'), period('health_treatments', 'treated_at'), period('hive_expenses', 'expense_date'),
        period('host_payments', 'paid_on'), period('harvests', 'harvest_date'),
        store.list('transit_logs', { gte: { moved_at: from }, lte: { moved_at: to }, order: 'moved_at' }),
      ])
      const sum = (rows: Row[], ...cols: string[]) => rows.reduce((t, r) => t + cols.reduce((s, c) => s + Number(r[c] ?? 0), 0), 0)
      // One move is stored once per hive with the full cost, so count each move once.
      // It belongs to the place the hives moved to, like in the cost screen.
      const trips = new Map(moves.filter(m => !apiary_id || m.to_apiary_id === eq.apiary_id)
        .map(m => [`${m.from_apiary_id}|${m.to_apiary_id}|${m.moved_at}`, m]))
      const costs = {
        visits_transport: sum(visits, 'transport_cost'), visits_supplies: sum(visits, 'supply_cost'),
        treatments: sum(treatments, 'cost'), hive_expenses: sum(expenses, 'amount'),
        land_rent: sum(rent, 'amount'), hive_moves: sum([...trips.values()], 'driver_cost', 'fuel_cost'),
      }
      const byCategory: Row = {}
      for (const e of expenses) byCategory[e.category ?? 'other'] = (byCategory[e.category ?? 'other'] ?? 0) + Number(e.amount ?? 0)
      const total = Object.values(costs).reduce((a, b) => a + b, 0)
      const kg = sum(harvests, 'kg_total')
      const value = harvests.reduce((t, h) => t + Number(h.kg_total ?? 0) * Number(h.price_per_kg ?? 0), 0)
      return { from, to, currency: 'SYP', costs, hive_expenses_by_category: byCategory, total_costs: total,
        harvest_kg: kg, harvest_value: value, harvests_without_price: harvests.filter(h => h.price_per_kg == null).length }
    },
  },

  propose_record: {
    description: 'Prepare ONE record for the user to confirm with a button. This does not save it. Call it once per record. '
      + 'Only include what the user said; never guess values. Never prepare a card again that is already open or saved. '
      + 'When the user adds or corrects a detail of an open card, send ALL its fields again with that card in replaces. Kinds and fields (* = required):\n' + describeRecords(),
    parameters: obj({
      kind: str('record kind'),
      data: str('JSON object with the fields, e.g. {"hive":"33","check_date":"2026-05-01","overall_health":4}'),
      replaces: str('id of the open card this one corrects or completes'),
      again: { type: 'boolean', description: 'true only after the user said that they really want the same record a second time' },
    }, ['kind', 'data']),
    async run(s, args) {
      let data = args.data
      if (typeof data === 'string') {
        try { data = JSON.parse(data) } catch { throw new InputError('data is not valid JSON.') }
      }
      const p = prepareRecord(s.ctx, args.kind, data)
      const values = { kind: p.kind, payload: p.row, summary: p.summary }
      const alike = s.cards.filter(c => c.kind === p.kind)
      let old: Row | undefined
      if (args.replaces) {
        old = s.cards.find(c => c.proposal_id === args.replaces && c.status === 'pending')
        if (!old) throw new InputError('This card is not open any more. Look at the card list.')
      } else if (args.again !== true) {
        const open = alike.find(c => c.status === 'pending' && within(p.row, c.payload))
        if (open && (!p.row.notes || same(p.row.notes, open.payload.notes))) {
          return { already_open: open.summary, note: 'This card is already on the screen. No second card was made.' }
        }
        if (alike.some(c => (c.status === 'saved' || c.status === 'saving') && (within(p.row, c.payload) || within(c.payload, p.row)))) {
          throw new InputError('This record is ALREADY SAVED, so no card was made. If the user was talking about something else, ignore it. '
            + 'Only if they just asked for it, ask: "هذا محفوظ من قبل. هل تريد تسجيله مرة ثانية؟" and use again=true after a yes.')
        }
        old = alike.find(c => c.status === 'pending' && within(c.payload, p.row)) // the same card with more details
        if ((open && !old) || (old?.payload.notes && !p.row.notes)) {
          throw new InputError(`This would lose details of the open card ${(old ?? open)!.proposal_id}. Send all its fields again with that id in replaces.`)
        }
      }
      if (old) {
        // Only while it is still open, so a card saved in this moment is never touched
        const [changed] = await s.store.update('assistant_proposals', { proposal_id: old.proposal_id, user_id: s.userId, status: 'pending' }, values)
        if (!changed) throw new InputError('The user has just decided about this card. Do not prepare it again.')
        s.cards = s.cards.map(c => c === old ? changed : c)
        s.proposals = [...s.proposals.filter(x => x.proposal_id !== changed.proposal_id), { proposal_id: changed.proposal_id, kind: p.kind, summary: p.summary }]
        return { updated: p.summary, saved: false, note: 'The open card was updated. Say it is prepared, not saved.' }
      }
      const saved = await s.store.insert('assistant_proposals', { user_id: s.userId, ...values })
      s.cards.unshift({ status: 'pending', ...saved })
      s.proposals.push({ proposal_id: saved.proposal_id, kind: p.kind, summary: p.summary })
      return { prepared: p.summary, saved: false, note: 'The user sees a card with a save button. Say it is prepared, not saved.' }
    },
  },

  remember: {
    description: 'Keep a short lasting fact the user told you (habits, plans, a hive\'s peculiarity). Not for data that belongs in a record.',
    parameters: obj({ note: str('one short sentence in Arabic'), hive: str('hive number if it is about one hive') }, ['note']),
    async run(s, args) {
      const content = String(args.note ?? '').trim()
      if (!content || content.length > 300) throw new InputError('note must be 1 to 300 characters.')
      if (s.memories.length >= MAX_MEMORIES) throw new InputError('Memory is full. Ask the user what to forget.')
      const hive_id = args.hive ? findHive(s.ctx, args.hive).hive_id : null
      const m = await s.store.insert('assistant_memory', { user_id: s.userId, content, hive_id })
      s.memories.push(m)
      return { remembered: content }
    },
  },

  forget: {
    description: 'Delete a memory note, only when the user asks for it. Use the id shown in your memory list.',
    parameters: obj({ memory_id: str('id from the memory list') }, ['memory_id']),
    async run(s, args) {
      const known = s.memories.find(m => m.memory_id === args.memory_id)
      if (!known) throw new InputError('No memory note with this id.')
      await s.store.remove('assistant_memory', { memory_id: known.memory_id, user_id: s.userId })
      s.memories = s.memories.filter(m => m !== known)
      return { forgotten: known.content }
    },
  },
}

export async function runTool(s: Session, name: string, args: Row): Promise<unknown> {
  if (!Object.hasOwn(TOOLS, name)) return { error: `Unknown tool ${name}.` }
  try {
    return await TOOLS[name].run(s, args ?? {})
  } catch (e) {
    // The AI can correct a wrong input. Anything else is a real failure.
    if (e instanceof InputError) return { error: e.message }
    throw e
  }
}
