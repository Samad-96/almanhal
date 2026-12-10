import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useFocusEffect } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { colors, fontSizes } from '../../lib/theme'
import { formatDateAr } from '../../lib/dates'

// ─── Types ────────────────────────────────────────────────────────────────────

interface ApiaryStats {
  apiary_id:     string
  name:          string
  region:        string | null
  season_start:  string | null
  season_end:    string | null
  isActive:      boolean
  visitCost:     number
  treatmentCost: number
  expenseCost:   number
  hostCost:      number
  transitCost:   number
  totalCost:     number
  kgTotal:       number
  revenue:       number
  costPerKg:     number | null
  profitPerKg:   number | null
  netProfit:     number
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number, decimals = 2): string {
  // Western digits everywhere (session 02 feedback)
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

function formatPeriod(start?: string | null, end?: string | null): string | null {
  if (!start && !end) return null
  const s = start ? formatDateAr(start, 'monthYear') : '?'
  const e = end   ? formatDateAr(end, 'monthYear')   : 'الآن'
  return `${s} ← ${e}`
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function CostPerKg() {
  const router = useRouter()

  const [stats,    setStats]    = useState<ApiaryStats[]>([])
  const [loading,  setLoading]  = useState(true)
  const [showAll,  setShowAll]  = useState(false)           // false = active only
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useFocusEffect(useCallback(() => { fetchData() }, [showAll]))

  async function fetchData() {
    setLoading(true)

    // 1. Fetch apiaries (filtered or all)
    let query = supabase
      .from('apiaries')
      .select('apiary_id, name, region, season_start, season_end')
      .order('name')
    if (!showAll) query = query.is('season_end', null)

    const { data: apiaries, error } = await query
    if (error || !apiaries?.length) {
      setStats([])
      setLoading(false)
      return
    }

    const ids = apiaries.map((a: any) => a.apiary_id as string)

    // 2. Parallel fetch from all cost/income tables
    const [visitsRes, treatRes, expRes, hostRes, transitRes, harvestRes] = await Promise.all([
      supabase
        .from('visit_logs')
        .select('apiary_id, transport_cost, supply_cost')
        .in('apiary_id', ids),
      supabase
        .from('health_treatments')
        .select('apiary_id, cost')
        .in('apiary_id', ids),
      supabase
        .from('hive_expenses')
        .select('apiary_id, amount')
        .in('apiary_id', ids),
      supabase
        .from('host_payments')
        .select('apiary_id, amount')
        .in('apiary_id', ids),
      supabase
        .from('transit_logs')
        .select('from_apiary_id, to_apiary_id, moved_at, driver_cost, fuel_cost')
        .in('to_apiary_id', ids),
      supabase
        .from('harvests')
        .select('apiary_id, kg_total, price_per_kg')
        .in('apiary_id', ids),
    ])

    // 3. Build per-apiary aggregation map
    const agg = new Map<string, {
      visitCost: number; treatmentCost: number; expenseCost: number
      hostCost: number; transitCost: number; kgTotal: number; revenue: number
    }>()
    for (const id of ids) {
      agg.set(id, { visitCost: 0, treatmentCost: 0, expenseCost: 0, hostCost: 0, transitCost: 0, kgTotal: 0, revenue: 0 })
    }

    // Visit costs
    for (const v of visitsRes.data ?? []) {
      const r = agg.get(v.apiary_id)
      if (r) r.visitCost += Number(v.transport_cost ?? 0) + Number(v.supply_cost ?? 0)
    }

    // Treatment costs (hive-level, apiary_id captured at insert time)
    for (const t of treatRes.data ?? []) {
      const r = agg.get(t.apiary_id)
      if (r) r.treatmentCost += Number(t.cost ?? 0)
    }

    // Hive expenses (hive-level, apiary_id captured at insert time)
    for (const e of expRes.data ?? []) {
      const r = agg.get(e.apiary_id)
      if (r) r.expenseCost += Number(e.amount ?? 0)
    }

    // Host/land payments
    for (const p of hostRes.data ?? []) {
      const r = agg.get(p.apiary_id)
      if (r) r.hostCost += Number(p.amount ?? 0)
    }

    // Transit costs — deduplicate per transit event (from+to+date)
    // because driver_cost/fuel_cost is stored on each hive row for the same move
    const seenTransits = new Set<string>()
    for (const t of transitRes.data ?? []) {
      const key = `${t.from_apiary_id}|${t.to_apiary_id}|${t.moved_at}`
      if (seenTransits.has(key)) continue
      seenTransits.add(key)
      const r = agg.get(t.to_apiary_id)
      if (r) r.transitCost += Number(t.driver_cost ?? 0) + Number(t.fuel_cost ?? 0)
    }

    // Harvests
    for (const h of harvestRes.data ?? []) {
      const r = agg.get(h.apiary_id)
      if (r) {
        r.kgTotal  += Number(h.kg_total    ?? 0)
        r.revenue  += Number(h.kg_total    ?? 0) * Number(h.price_per_kg ?? 0)
      }
    }

    // 4. Compute derived values and build final stats array
    const result: ApiaryStats[] = (apiaries as any[]).map(a => {
      const g         = agg.get(a.apiary_id)!
      const totalCost = g.visitCost + g.treatmentCost + g.expenseCost + g.hostCost + g.transitCost
      const costPerKg   = g.kgTotal > 0 ? totalCost / g.kgTotal : null
      const avgPrPerKg  = g.kgTotal > 0 ? g.revenue / g.kgTotal : null
      const profitPerKg = costPerKg != null && avgPrPerKg != null ? avgPrPerKg - costPerKg : null
      const netProfit   = g.revenue - totalCost

      return {
        apiary_id:    a.apiary_id,
        name:         a.name,
        region:       a.region,
        season_start: a.season_start,
        season_end:   a.season_end,
        isActive:     !a.season_end,
        visitCost:     g.visitCost,
        treatmentCost: g.treatmentCost,
        expenseCost:   g.expenseCost,
        hostCost:      g.hostCost,
        transitCost:   g.transitCost,
        totalCost,
        kgTotal:    g.kgTotal,
        revenue:    g.revenue,
        costPerKg,
        profitPerKg,
        netProfit,
      }
    })

    setStats(result)
    setLoading(false)
  }

  function toggleExpanded(id: string) {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  return (
    <View style={s.root}>

      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <Text style={s.headerTitle}>التكلفة لكل كيلو 📊</Text>
        <Pressable
          style={[s.filterBtn, showAll && s.filterBtnAll]}
          onPress={() => setShowAll(v => !v)}
        >
          <Text style={[s.filterBtnText, showAll && s.filterBtnTextAll]}>
            {showAll ? 'الكل' : 'نشطة'}
          </Text>
        </Pressable>
      </View>

      {loading && (
        <View style={s.center}>
          <ActivityIndicator color={colors.amber[500]} size="large" />
        </View>
      )}

      {!loading && stats.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>📊</Text>
          <Text style={s.emptyTitle}>لا توجد مناحل</Text>
          {!showAll && (
            <Text style={s.emptyHint}>اضغط "نشطة" لعرض جميع المواسم</Text>
          )}
        </View>
      )}

      <FlatList
        data={stats}
        keyExtractor={item => item.apiary_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const isOpen   = expanded.has(item.apiary_id)
          const period   = formatPeriod(item.season_start, item.season_end)
          const isProfit = item.netProfit >= 0
          const hasData  = item.kgTotal > 0 || item.totalCost > 0

          return (
            <View style={s.card}>

              {/* ── Card header ── */}
              <Pressable onPress={() => toggleExpanded(item.apiary_id)} style={s.cardHeader}>
                <View style={s.cardHeaderMeta}>
                  <Text style={s.cardName}>{item.name}</Text>
                  {period && <Text style={s.cardPeriod}>{period}</Text>}
                  {item.region && <Text style={s.cardRegion}>📍 {item.region}</Text>}
                </View>
                <View style={s.cardHeaderRight}>
                  {item.isActive && (
                    <View style={s.activePill}>
                      <Text style={s.activePillText}>نشط</Text>
                    </View>
                  )}
                  <Text style={s.expandIcon}>{isOpen ? '▲' : '▼'}</Text>
                </View>
              </Pressable>

              {/* ── Summary row ── */}
              {hasData ? (
                <View style={s.summaryRow}>
                  <SummaryCell
                    value={item.kgTotal > 0 ? item.kgTotal.toFixed(1) : '—'}
                    label="🍯 كغ"
                  />
                  <SummaryCell
                    value={item.costPerKg != null ? fmt(item.costPerKg) : '—'}
                    label="⚖️ تكلفة/كغ (ل.س)"
                    color={item.costPerKg != null ? colors.red[600] : undefined}
                  />
                  <SummaryCell
                    value={item.profitPerKg != null ? fmt(item.profitPerKg) : '—'}
                    label="💹 ربح/كغ"
                    color={
                      item.profitPerKg == null ? undefined
                        : item.profitPerKg >= 0 ? colors.green[600] : colors.red[600]
                    }
                  />
                  <SummaryCell
                    value={(isProfit ? '✅ ' : '❌ ') + Math.abs(item.netProfit).toFixed(0)}
                    label="صافي"
                    color={isProfit ? colors.green[700] : colors.red[600]}
                  />
                </View>
              ) : (
                <View style={s.noDataRow}>
                  <Text style={s.noDataText}>لا توجد بيانات بعد</Text>
                </View>
              )}

              {/* ── Expandable breakdown ── */}
              {isOpen && (
                <View style={s.breakdown}>
                  <View style={s.breakdownDivider} />

                  {/* Costs */}
                  <Text style={s.breakdownTitle}>التكاليف</Text>
                  <BreakdownRow label="🚗 زيارات"         value={item.visitCost}     show={item.visitCost > 0} />
                  <BreakdownRow label="💊 علاجات"         value={item.treatmentCost} show={item.treatmentCost > 0} />
                  <BreakdownRow label="💰 مصاريف الخلايا" value={item.expenseCost}   show={item.expenseCost > 0} />
                  <BreakdownRow label="🏡 أجار الأرض"     value={item.hostCost}      show={item.hostCost > 0} />
                  <BreakdownRow label="🚚 نقل الخلايا"    value={item.transitCost}   show={item.transitCost > 0} />

                  {item.totalCost === 0 && (
                    <Text style={s.noDataText}>لا توجد تكاليف مسجلة</Text>
                  )}

                  <View style={[s.breakdownRow, s.totalRow]}>
                    <Text style={s.totalValue}>{fmt(item.totalCost)}</Text>
                    <Text style={s.totalLabel}>إجمالي التكاليف</Text>
                  </View>

                  <View style={s.breakdownDivider} />

                  {/* Revenue */}
                  <Text style={s.breakdownTitle}>الإيرادات</Text>
                  <View style={s.breakdownRow}>
                    <Text style={s.breakdownValue}>{item.kgTotal.toFixed(1)} كغ</Text>
                    <Text style={s.breakdownLabel}>🍯 إجمالي المحصول</Text>
                  </View>
                  <View style={s.breakdownRow}>
                    <Text style={s.breakdownValue}>{fmt(item.revenue)}</Text>
                    <Text style={s.breakdownLabel}>💵 إجمالي الإيراد</Text>
                  </View>

                  {/* Net profit box */}
                  <View style={[s.netBox, { backgroundColor: isProfit ? colors.green[50] : colors.red[50] }]}>
                    <Text style={[s.netValue, { color: isProfit ? colors.green[700] : colors.red[700] }]}>
                      {isProfit ? '+' : ''}{fmt(item.netProfit)}
                    </Text>
                    <Text style={[s.netLabel, { color: isProfit ? colors.green[700] : colors.red[700] }]}>
                      {isProfit ? '✅ ربح صافي' : '❌ خسارة'}
                    </Text>
                  </View>
                </View>
              )}

            </View>
          )
        }}
      />

    </View>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SummaryCell({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={sc.cell}>
      <Text style={[sc.value, color ? { color } : null]}>{value}</Text>
      <Text style={sc.label}>{label}</Text>
    </View>
  )
}

function BreakdownRow({ label, value, show }: { label: string; value: number; show: boolean }) {
  if (!show) return null
  return (
    <View style={s.breakdownRow}>
      <Text style={s.breakdownValue}>{fmt(value)}</Text>
      <Text style={s.breakdownLabel}>{label}</Text>
    </View>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const sc = StyleSheet.create({
  cell:  { alignItems: 'center', flex: 1 },
  value: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[800], textAlign: 'center' },
  label: { fontSize: 10, color: colors.gray[400], marginTop: 2, textAlign: 'center' },
})

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.gray[50] },

  // Header
  header: {
    backgroundColor: colors.gray[900],
    paddingTop: 56, paddingBottom: 14, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn:     { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText: { color: colors.white, fontSize: fontSizes.lg },
  headerTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  filterBtn: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
    backgroundColor: colors.green[100],
  },
  filterBtnText:    { fontSize: fontSizes.xs, fontWeight: '700', color: colors.green[700] },
  filterBtnAll:     { backgroundColor: colors.amber[100] },
  filterBtnTextAll: { color: colors.amber[700] },

  // States
  center:     { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyEmoji: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: fontSizes.base, color: colors.gray[500], marginBottom: 4 },
  emptyHint:  { fontSize: fontSizes.sm, color: colors.gray[400] },

  // List
  list: { padding: 16, paddingBottom: 40, gap: 12 },

  // Card
  card: {
    backgroundColor: colors.white, borderRadius: 16,
    borderWidth: 1, borderColor: colors.gray[100],
    shadowColor: colors.black, shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
    overflow: 'hidden',
  },

  // Card header
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10,
  },
  cardHeaderMeta: { flex: 1, alignItems: 'flex-end' },
  cardName:       { fontSize: fontSizes.base, fontWeight: '700', color: colors.gray[900], textAlign: 'right' },
  cardPeriod:     { fontSize: fontSizes.xs, color: colors.gray[400], marginTop: 2, textAlign: 'right' },
  cardRegion:     { fontSize: fontSizes.xs, color: colors.gray[400], marginTop: 1, textAlign: 'right' },
  cardHeaderRight:{ alignItems: 'center', gap: 6, marginRight: 10 },
  activePill: {
    backgroundColor: colors.green[100], borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  activePillText: { fontSize: 10, color: colors.green[700], fontWeight: '700' },
  expandIcon:     { fontSize: 10, color: colors.gray[400] },

  // Summary row
  summaryRow: {
    flexDirection: 'row',
    borderTopWidth: 1, borderTopColor: colors.gray[100],
    paddingVertical: 10, paddingHorizontal: 8,
  },
  noDataRow: {
    borderTopWidth: 1, borderTopColor: colors.gray[100],
    paddingVertical: 10, alignItems: 'center',
  },
  noDataText: { fontSize: fontSizes.xs, color: colors.gray[400] },

  // Breakdown
  breakdown:       { paddingHorizontal: 14, paddingBottom: 14 },
  breakdownDivider:{ height: 1, backgroundColor: colors.gray[100], marginVertical: 10 },
  breakdownTitle:  { fontSize: fontSizes.xs, fontWeight: '700', color: colors.gray[400], textAlign: 'right', marginBottom: 8 },
  breakdownRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  breakdownLabel:  { fontSize: fontSizes.xs, color: colors.gray[600], textAlign: 'right' },
  breakdownValue:  { fontSize: fontSizes.xs, fontWeight: '600', color: colors.gray[800] },

  // Totals
  totalRow:   { borderTopWidth: 1, borderTopColor: colors.gray[100], marginTop: 4, paddingTop: 8 },
  totalLabel: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[800] },
  totalValue: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[900] },

  // Net profit box
  netBox: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderRadius: 10, padding: 10, marginTop: 10,
  },
  netValue: { fontSize: fontSizes.base, fontWeight: '800' },
  netLabel: { fontSize: fontSizes.sm,   fontWeight: '700' },
})
