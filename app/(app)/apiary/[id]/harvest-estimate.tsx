import { useEffect, useState } from 'react'
import {
  View, Text, Pressable, FlatList, StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'

// F1 (feedback session 01): estimate each hive's share of an apiary harvest from
// the last pre-harvest inspection. Agreed kg semantics for honey_stores:
//   ممتلئة (full) = 10–15 kg → midpoint 12.5
//   متوسطة (partial) = 6–10 kg → midpoint 8
//   منخفضة (low) = < 6 kg → 3
//   فارغة (empty) = 0
// Colony strength nudges the weight up/down (assumption, revisit after first real harvest).
const STORES_WEIGHT: Record<string, number> = { full: 12.5, partial: 8, low: 3, empty: 0 }
const STRENGTH_FACTOR: Record<string, number> = { strong: 1.2, medium: 1.0, weak: 0.8 }

const STORES_LABEL: Record<string, string> = {
  full: 'ممتلئة', partial: 'متوسطة', low: 'منخفضة', empty: 'فارغة',
}
const STRENGTH_LABEL: Record<string, string> = {
  strong: 'قوية', medium: 'متوسطة', weak: 'ضعيفة',
}

interface HiveEstimate {
  hive_id:   string
  label:     string
  stores:    string | null
  strength:  string | null
  checkDate: string | null
  estKg:     number | null
}

export default function HarvestEstimate() {
  const router = useRouter()
  const { id, harvestId } = useLocalSearchParams<{ id: string; harvestId: string }>()

  const [loading,     setLoading]     = useState(true)
  const [harvestDate, setHarvestDate] = useState('')
  const [kgTotal,     setKgTotal]     = useState(0)
  const [rows,        setRows]        = useState<HiveEstimate[]>([])

  useEffect(() => {
    async function load() {
      const { data: harvest } = await supabase
        .from('harvests')
        .select('harvest_date, kg_total')
        .eq('harvest_id', harvestId)
        .single()
      if (!harvest) { setLoading(false); return }
      setHarvestDate(harvest.harvest_date)
      setKgTotal(Number(harvest.kg_total))

      const [{ data: hives }, { data: inspections }] = await Promise.all([
        supabase.from('hives')
          .select('hive_id, label')
          .eq('apiary_id', id)
          .eq('status', 'active')
          .order('label'),
        supabase.from('inspections')
          .select('hive_id, check_date, honey_stores, population_strength')
          .eq('apiary_id', id)
          .lte('check_date', harvest.harvest_date)
          .order('check_date', { ascending: false }),
      ])

      // last pre-harvest inspection per hive
      const lastIns = new Map<string, { check_date: string; honey_stores: string | null; population_strength: string | null }>()
      for (const ins of inspections ?? []) {
        if (!lastIns.has(ins.hive_id)) lastIns.set(ins.hive_id, ins)
      }

      const weighted = (hives ?? []).map(h => {
        const ins = lastIns.get(h.hive_id)
        const base = ins?.honey_stores != null ? STORES_WEIGHT[ins.honey_stores] ?? null : null
        const factor = STRENGTH_FACTOR[ins?.population_strength ?? ''] ?? 1.0
        return {
          hive_id:   h.hive_id,
          label:     h.label,
          stores:    ins?.honey_stores ?? null,
          strength:  ins?.population_strength ?? null,
          checkDate: ins?.check_date ?? null,
          weight:    base != null ? base * factor : null,
        }
      })

      const totalWeight = weighted.reduce((sum, w) => sum + (w.weight ?? 0), 0)
      setRows(weighted.map(w => ({
        hive_id:   w.hive_id,
        label:     w.label,
        stores:    w.stores,
        strength:  w.strength,
        checkDate: w.checkDate,
        estKg:     w.weight != null && totalWeight > 0
          ? Number(harvest.kg_total) * (w.weight / totalWeight)
          : null,
      })))
      setLoading(false)
    }
    load()
  }, [id, harvestId])

  const withData    = rows.filter(r => r.estKg != null)
  const withoutData = rows.filter(r => r.estKg == null)

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>تقدير الحصاد حسب الخلية 📊</Text>
          {!loading && (
            <Text style={s.headerSub}>{harvestDate} · الإجمالي {kgTotal.toFixed(1)} كغ</Text>
          )}
        </View>
        <View style={{ width: 36 }} />
      </View>

      {loading && (
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      )}

      {!loading && withData.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>🔍</Text>
          <Text style={s.emptyTitle}>لا توجد بيانات كافية للتقدير</Text>
          <Text style={s.emptyHint}>
            سجّل تفقداً لكل خلية قبل الحصاد (مخزون العسل + قوة الشعبة){'\n'}ليتمكن التطبيق من توزيع الكمية تقديرياً
          </Text>
        </View>
      )}

      {!loading && withData.length > 0 && (
        <FlatList
          data={withData}
          keyExtractor={item => item.hive_id}
          contentContainerStyle={s.list}
          ListHeaderComponent={
            <Text style={s.note}>
              توزيع تقديري بناءً على آخر تفقد قبل الحصاد (مخزون العسل وقوة الشعبة)
            </Text>
          }
          renderItem={({ item }) => (
            <View style={s.card}>
              <View style={s.cardTop}>
                <Text style={s.estKg}>{item.estKg!.toFixed(1)} كغ 🍯</Text>
                <Text style={s.hiveLabel}>خلية {item.label}</Text>
              </View>
              <Text style={s.meta}>
                {item.stores ? `المخزون: ${STORES_LABEL[item.stores] ?? item.stores}` : ''}
                {item.strength ? ` · القوة: ${STRENGTH_LABEL[item.strength] ?? item.strength}` : ''}
                {item.checkDate ? ` · تفقد ${item.checkDate}` : ''}
              </Text>
            </View>
          )}
          ListFooterComponent={
            withoutData.length > 0 ? (
              <View style={s.noDataBox}>
                <Text style={s.noDataTitle}>بدون تفقد قبل الحصاد ({withoutData.length})</Text>
                <Text style={s.noDataText}>
                  {withoutData.map(r => `خلية ${r.label}`).join(' · ')}
                </Text>
              </View>
            ) : null
          }
        />
      )}
    </View>
  )
}

const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: colors.gray[50] },
  center:      { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header:      { backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16,
                 flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:     { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText: { color: colors.white, fontSize: fontSizes.lg },
  headerCenter:{ alignItems: 'center' },
  headerTitle: { fontSize: fontSizes.base, fontWeight: '700', color: colors.white },
  headerSub:   { fontSize: fontSizes.xs, color: colors.gray[400], marginTop: 2 },
  list:        { padding: 16, gap: 10 },
  note:        { fontSize: fontSizes.xs, color: colors.gray[400], textAlign: 'right', marginBottom: 6 },
  card:        { backgroundColor: colors.white, borderRadius: 14, padding: 14,
                 borderWidth: 1, borderColor: colors.gray[100] },
  cardTop:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hiveLabel:   { fontSize: fontSizes.base, fontWeight: '700', color: colors.gray[900] },
  estKg:       { fontSize: fontSizes.base, fontWeight: '700', color: colors.amber[600] },
  meta:        { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginTop: 6 },
  emptyEmoji:  { fontSize: 40, marginBottom: 12 },
  emptyTitle:  { fontSize: fontSizes.base, fontWeight: '700', color: colors.gray[700], marginBottom: 6 },
  emptyHint:   { fontSize: fontSizes.sm, color: colors.gray[400], textAlign: 'center', lineHeight: 20 },
  noDataBox:   { backgroundColor: colors.gray[100], borderRadius: 14, padding: 14, marginTop: 8 },
  noDataTitle: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[700], textAlign: 'right' },
  noDataText:  { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginTop: 4 },
})
