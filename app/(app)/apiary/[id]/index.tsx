import { useCallback, useMemo, useState } from 'react'
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator, Alert, useWindowDimensions,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { ui, healthLevel } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'
import {
  AppHeader, RoundButton, RecordButton, SectionButton, StatBox, Chip,
  HiveTile, HiveLegend, BigButton, Card,
} from '../../../../components/ui'

// ─── Types ────────────────────────────────────────────────────────────────────

interface HiveRow {
  hive_id:   string
  label:     string
  status:    string
  level:     number        // tile level, see healthLevel()
  lastCheck: string | null
  daysAgo:   number | null
}

interface ApiaryInfo {
  name:         string
  region:       string | null
  target_flora: string | null
  season_start: string | null
  season_end:   string | null
}

type Filter = 'all' | 'active' | 'attention'
type Sort   = 'worst' | 'number'

const LATE_DAYS = 10
// Weakest first: ضعيفة, وسط, لم تُفحص, جيدة, ممتازة, then inactive last
const RANK: Record<number, number> = { 1: 0, 2: 1, [-1]: 2, 3: 3, 4: 4, 0: 5 }

function daysSince(date: string | null): number | null {
  if (!date) return null
  const d = new Date(date)
  if (isNaN(d.getTime())) return null
  return Math.floor((Date.now() - d.getTime()) / 86_400_000)
}

// Numeric labels sort as numbers (2 before 10), others alphabetically
function byLabel(a: HiveRow, b: HiveRow) {
  const na = Number(a.label), nb = Number(b.label)
  if (!isNaN(na) && !isNaN(nb)) return na - nb
  return a.label.localeCompare(b.label)
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ApiaryHives() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { width } = useWindowDimensions()

  const [apiary,  setApiary]  = useState<ApiaryInfo | null>(null)
  const [hives,   setHives]   = useState<HiveRow[]>([])
  const [counts,  setCounts]  = useState({ visits: 0, kg: 0, rent: 0 })
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState<string | null>(null)
  const [filter,  setFilter]  = useState<Filter>('all')
  const [sort,    setSort]    = useState<Sort>('worst')
  const [lateOnly, setLateOnly] = useState(false)

  useFocusEffect(useCallback(() => { if (id) fetchData() }, [id]))

  async function fetchData() {
    setLoading(true)

    const [apiaryRes, hivesRes, visitsRes, harvestsRes, paysRes] = await Promise.all([
      supabase.from('apiaries').select('name, region, target_flora, season_start, season_end').eq('apiary_id', id).single(),
      supabase.from('hives').select('hive_id, label, status, inspections(check_date, overall_health)').eq('apiary_id', id),
      supabase.from('visit_logs').select('visit_id', { count: 'exact', head: true }).eq('apiary_id', id),
      supabase.from('harvests').select('kg_total').eq('apiary_id', id),
      supabase.from('host_payments').select('amount').eq('apiary_id', id),
    ])

    if (apiaryRes.error) { setError(apiaryRes.error.message); setLoading(false); return }
    setError(null)
    setApiary(apiaryRes.data)

    const rows: HiveRow[] = (hivesRes.data ?? []).map((h: any) => {
      const latest = [...(h.inspections ?? [])]
        .sort((a: any, b: any) => String(b.check_date).localeCompare(String(a.check_date)))[0]
      return {
        hive_id:   h.hive_id,
        label:     String(h.label),
        status:    h.status,
        level:     healthLevel(latest?.overall_health ?? null, h.status),
        lastCheck: latest?.check_date ?? null,
        daysAgo:   daysSince(latest?.check_date ?? null),
      }
    })
    setHives(rows)
    setCounts({
      visits: visitsRes.count ?? 0,
      kg:     (harvestsRes.data ?? []).reduce((s: number, r: any) => s + (Number(r.kg_total) || 0), 0),
      rent:   (paysRes.data ?? []).reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0),
    })
    setLoading(false)
  }

  // Long press on a tile: edit or delete (the old list had small icons per card)
  function openHiveMenu(item: HiveRow) {
    Alert.alert(`خلية ${item.label}`, undefined, [
      { text: 'تعديل الخلية', onPress: () => router.push(`/(app)/hive/${item.hive_id}/edit`) },
      { text: 'حذف الخلية', style: 'destructive', onPress: () => confirmDelete(item) },
      { text: 'إلغاء', style: 'cancel' },
    ])
  }

  function confirmDelete(item: HiveRow) {
    Alert.alert(
      'حذف الخلية',
      `هل تريد حذف خلية "${item.label}" وجميع فحوصاتها وسجلاتها؟ لا يمكن التراجع.`,
      [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'حذف', style: 'destructive', onPress: () => deleteHive(item.hive_id) },
      ],
    )
  }

  async function deleteHive(hiveId: string) {
    await supabase.from('inspections').delete().eq('hive_id', hiveId)
    await supabase.from('health_treatments').delete().eq('hive_id', hiveId)
    await supabase.from('hive_expenses').delete().eq('hive_id', hiveId)
    await supabase.from('harvests').delete().eq('hive_id', hiveId)
    await supabase.from('transit_logs').delete().eq('hive_id', hiveId)
    const { error: err } = await supabase.from('hives').delete().eq('hive_id', hiveId)
    if (err) { Alert.alert('خطأ', err.message); return }
    setHives(prev => prev.filter(h => h.hive_id !== hiveId))
  }

  const activeCount    = hives.filter(h => h.status === 'active').length
  const attention      = (h: HiveRow) => h.level === 1 || h.level === 2
  const attentionCount = hives.filter(attention).length
  const isLate         = (h: HiveRow) => h.status === 'active' && (h.daysAgo == null || h.daysAgo > LATE_DAYS)

  const shown = useMemo(() => {
    let list = hives.filter(h =>
      filter === 'all' ? true : filter === 'active' ? h.status === 'active' : attention(h))
    if (lateOnly) list = list.filter(isLate)
    return [...list].sort(sort === 'worst'
      ? (a, b) => RANK[a.level] - RANK[b.level] || (b.daysAgo ?? 999) - (a.daysAgo ?? 999) || byLabel(a, b)
      : byLabel)
  }, [hives, filter, sort, lateOnly])

  // 5 tiles per row, filling the width (16 px side padding, 8 px gaps)
  const tileSize = Math.floor((Math.min(width, 520) - 32 - 4 * 8) / 5)
  const period = apiary?.season_start ? formatDateAr(apiary.season_start, 'monthYear') : null
  const fmt = (n: number) => n.toLocaleString('en-US')

  return (
    <View style={s.root}>
      <AppHeader
        title={apiary?.name ?? '…'}
        sub={[period, apiary?.season_end ? 'انتهى' : null, apiary?.region].filter(Boolean).join(' · ') || undefined}
        onBack={() => router.back()}
        right={<RoundButton icon="create-outline" label="تعديل المنحل" onPress={() => router.push(`/(app)/apiary/${id}/edit`)} />}
      >
        <RecordButton
          title="سجّل فحص الخلايا"
          sub="تسجيل صوتي واحد لكل خلايا المنحل"
          onPress={() => router.push(`/(app)/apiary/${id}/voice-inspection`)}
        />
      </AppHeader>

      <ScrollView contentContainerStyle={s.body}>
        {loading && <ActivityIndicator color={ui.amber} size="large" style={{ marginTop: 30 }} />}

        {error && (
          <Card style={{ borderColor: ui.bad }}>
            <Text style={s.errorText}>تعذّر التحميل: {error}</Text>
            <BigButton label="إعادة المحاولة" icon="refresh" variant="outline" onPress={fetchData} style={{ marginTop: 12 }} />
          </Card>
        )}

        {!loading && !error && (
          <>
            <View style={s.row2}>
              <SectionButton icon="car-outline" title="زيارات" sub={`${counts.visits} زيارة`} onPress={() => router.push(`/(app)/apiary/${id}/visits`)} />
              <SectionButton icon="flask-outline" title="محاصيل" sub={`${fmt(counts.kg)} كغ`} onPress={() => router.push(`/(app)/apiary/${id}/harvests`)} />
            </View>
            <View style={s.row2}>
              <SectionButton icon="home-outline" title="أجار الأرض" sub={`${fmt(counts.rent)} ل.س`} onPress={() => router.push(`/(app)/apiary/${id}/host-payments`)} />
              <SectionButton icon="bus-outline" title="نقل خلايا" sub="إلى منحل آخر" onPress={() => router.push(`/(app)/apiary/${id}/move-hives`)} />
            </View>

            {hives.length === 0 ? (
              <Card style={{ alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 44 }}>🐝</Text>
                <Text style={s.emptyTitle}>لا توجد خلايا بعد</Text>
                <Text style={s.emptyHint}>أضف أول خلية بالزر في الأسفل</Text>
              </Card>
            ) : (
              <>
                <View style={s.row3}>
                  <StatBox value={hives.length} label="خلية" selected={filter === 'all'} onPress={() => setFilter('all')} />
                  <StatBox value={activeCount} label="نشطة" selected={filter === 'active'} onPress={() => setFilter('active')} />
                  <StatBox value={attentionCount} label="تحتاج انتباه" danger selected={filter === 'attention'} onPress={() => setFilter('attention')} />
                </View>

                <View style={s.chips}>
                  <Chip label="الأضعف أولاً" selected={sort === 'worst'} onPress={() => setSort('worst')} />
                  <Chip label="حسب الرقم" selected={sort === 'number'} onPress={() => setSort('number')} />
                  <Chip label="فحص متأخر" selected={lateOnly} onPress={() => setLateOnly(v => !v)} />
                </View>

                <HiveLegend />

                {shown.length === 0
                  ? <Text style={s.emptyHint}>لا توجد خلايا بهذا الفلتر</Text>
                  : (
                    <View style={s.grid}>
                      {shown.map(h => (
                        <HiveTile
                          key={h.hive_id}
                          label={h.label}
                          level={h.level}
                          late={isLate(h)}
                          size={tileSize}
                          onPress={() => router.push(`/(app)/hive/${h.hive_id}`)}
                          onLongPress={() => openHiveMenu(h)}
                        />
                      ))}
                    </View>
                  )}
                <Text style={s.hint}>اضغط على خلية لفتحها · اضغط مطولاً لتعديلها أو حذفها</Text>
              </>
            )}

            <BigButton label="خلية جديدة" icon="add" variant="outline" onPress={() => router.push(`/(app)/apiary/${id}/add-hive`)} />
          </>
        )}
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root:       { flex: 1, backgroundColor: ui.paper },
  body:       { padding: 16, gap: 14, paddingBottom: 40 },
  row2:       { flexDirection: 'row', gap: 10 },
  row3:       { flexDirection: 'row', gap: 10 },
  chips:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint:       { fontSize: 15, color: ui.ink2, textAlign: 'center' },
  errorText:  { fontSize: 17, fontWeight: '700', color: ui.bad },
  emptyTitle: { fontSize: 21, fontWeight: '900', color: ui.ink },
  emptyHint:  { fontSize: 17, color: ui.ink2, textAlign: 'center' },
})
