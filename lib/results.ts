// What a place cost and brought in. Same calculation as before the redesign.
type Row = Record<string, any>
export interface Input { visits: Row[]; treatments: Row[]; expenses: Row[]; rent: Row[]; moves: Row[]; harvests: Row[] }
export interface Result {
  visits: number; treatments: number; expenses: number; rent: number; moves: number
  cost: number; kg: number; revenue: number; net: number
  costPerKg: number | null
  /** kg without a price: revenue and profit are too low */
  unpriced: number
}
const n = (x: unknown) => Number(x ?? 0)
const sum = (rows: Row[], f: (r: Row) => number) => rows.reduce((t, r) => t + f(r), 0)

/** `ids` = the places to add up */
export function results(input: Input, ids: string[]): Result {
  const here = (rows: Row[], key = 'apiary_id') => rows.filter(r => ids.includes(r[key]))
  // A move is stored once per hive, with the cost of the whole trip on every row
  const trips = new Map(here(input.moves, 'to_apiary_id').map(t => [`${t.from_apiary_id}|${t.to_apiary_id}|${t.moved_at}`, t] as const).reverse())
  const visits     = sum(here(input.visits), r => n(r.transport_cost) + n(r.supply_cost))
  const treatments = sum(here(input.treatments), r => n(r.cost))
  const expenses   = sum(here(input.expenses), r => n(r.amount))
  const rent       = sum(here(input.rent), r => n(r.amount))
  const moves      = sum([...trips.values()], r => n(r.driver_cost) + n(r.fuel_cost))
  const harvests   = here(input.harvests)
  const kg         = sum(harvests, r => n(r.kg_total))
  const revenue    = sum(harvests, r => n(r.kg_total) * n(r.price_per_kg))
  const cost = visits + treatments + expenses + rent + moves
  return { visits, treatments, expenses, rent, moves, cost, kg, revenue, net: revenue - cost, costPerKg: kg > 0 ? cost / kg : null, unpriced: sum(harvests.filter(h => h.price_per_kg == null), r => n(r.kg_total)) }
}
