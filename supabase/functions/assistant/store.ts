// Narrow data access, so the assistant can run on Supabase or on test data.

export type Row = Record<string, any>

export interface Query {
  eq?:    Row
  gte?:   Row
  lte?:   Row
  order:  string          // column, newest first
  limit?: number          // omit to read everything
}

export interface Store {
  list(table: string, q: Query): Promise<Row[]>
  insert(table: string, row: Row): Promise<Row>
  /** Updates the rows matching `where` and returns them. */
  update(table: string, where: Row, values: Row): Promise<Row[]>
  remove(table: string, where: Row): Promise<Row[]>
}

export const PRIMARY_KEY: Record<string, string> = {
  apiaries: 'apiary_id', hives: 'hive_id', inspections: 'inspection_id',
  health_treatments: 'treatment_id', hive_expenses: 'expense_id', harvests: 'harvest_id',
  visit_logs: 'visit_id', host_payments: 'payment_id', transit_logs: 'transit_id',
  tasks: 'task_id', assistant_messages: 'message_id', assistant_memory: 'memory_id',
  assistant_proposals: 'proposal_id',
}

const PAGE = 1000 // Supabase returns at most 1000 rows per request

/** `client` must be signed in as the user, so row level security applies. */
export function supabaseStore(client: any): Store {
  function check<T>(res: { data: T | null; error: { message: string } | null }): T {
    if (res.error) throw new Error(res.error.message)
    return res.data as T
  }
  return {
    async list(table, q) {
      const rows: Row[] = []
      const max = q.limit ?? Infinity
      while (rows.length < max) {
        const size = Math.min(PAGE, max - rows.length)
        let req = client.from(table).select('*')
        for (const [k, v] of Object.entries(q.eq  ?? {})) req = v === null ? req.is(k, null) : req.eq(k, v)
        for (const [k, v] of Object.entries(q.gte ?? {})) req = req.gte(k, v)
        for (const [k, v] of Object.entries(q.lte ?? {})) req = req.lte(k, v)
        const page: Row[] = check(await req
          .order(q.order, { ascending: false })
          .order(PRIMARY_KEY[table], { ascending: true }) // stable pages
          .range(rows.length, rows.length + size - 1))
        rows.push(...page)
        if (page.length < size) break
      }
      return rows
    },
    async insert(table, row) {
      return check(await client.from(table).insert(row).select().single()) as Row
    },
    async update(table, where, values) {
      let req = client.from(table).update(values)
      for (const [k, v] of Object.entries(where)) req = req.eq(k, v)
      return check(await req.select()) as Row[]
    },
    async remove(table, where) {
      if (Object.keys(where).length === 0) throw new Error('remove needs a condition')
      let req = client.from(table).delete()
      for (const [k, v] of Object.entries(where)) req = req.eq(k, v)
      return check(await req.select()) as Row[]
    },
  }
}
