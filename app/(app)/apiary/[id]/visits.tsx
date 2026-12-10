import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'

interface VisitRow {
  visit_id:           string
  visit_date:         string
  transport_mode:     string | null
  purpose_inspection: boolean
  purpose_treatment:  boolean
  purpose_harvest:    boolean
  purpose_other:      boolean
  transport_cost:     number | null
  supply_cost:        number | null
  distance_km:        number | null
  notes:              string | null
}

const TRANSPORT_LABEL: Record<string, string> = {
  car:    'سيارة 🚗',
  public: 'مواصلات 🚌',
  walk:   'مشياً 🚶',
}

function purposesList(row: VisitRow): string {
  const ps: string[] = []
  if (row.purpose_inspection) ps.push('فحص')
  if (row.purpose_treatment)  ps.push('علاج')
  if (row.purpose_harvest)    ps.push('حصاد')
  if (row.purpose_other)      ps.push('أخرى')
  return ps.join(' · ')
}

export default function Visits() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [visits,  setVisits]  = useState<VisitRow[]>([])
  const [loading, setLoading] = useState(true)

  useFocusEffect(useCallback(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('visit_logs')
        .select('visit_id, visit_date, transport_mode, purpose_inspection, purpose_treatment, purpose_harvest, purpose_other, transport_cost, supply_cost, distance_km, notes')
        .eq('apiary_id', id)
        .order('visit_date', { ascending: false })
      setVisits(data ?? [])
      setLoading(false)
    }
    load()
  }, [id]))

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <Text style={s.headerTitle}>زيارات المنحل 🚗</Text>
        <Pressable
          style={s.addBtn}
          onPress={() => router.push(`/(app)/apiary/${id}/add-visit`)}
        >
          <Text style={s.addBtnText}>＋</Text>
        </Pressable>
      </View>

      {loading && (
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      )}

      {!loading && visits.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>🚗</Text>
          <Text style={s.emptyTitle}>لا توجد زيارات بعد</Text>
          <Text style={s.emptyHint}>اضغط + لتسجيل أول زيارة</Text>
        </View>
      )}

      <FlatList
        data={visits}
        keyExtractor={item => item.visit_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const dateStr = formatDateAr(item.visit_date)
          const purposes = purposesList(item)
          const totalCost = (Number(item.transport_cost ?? 0) + Number(item.supply_cost ?? 0))

          return (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.75}
              onPress={() => router.push(`/(app)/apiary/${id}/edit-visit?visitId=${item.visit_id}`)}
            >
              <View style={s.cardTop}>
                <Text style={s.date}>{dateStr}</Text>
                {totalCost > 0 && <Text style={s.cost}>{totalCost.toFixed(0)} ل.س</Text>}
              </View>
              {purposes ? <Text style={s.purposes}>{purposes}</Text> : null}
              <View style={s.metaRow}>
                {item.transport_mode && (
                  <Text style={s.meta}>{TRANSPORT_LABEL[item.transport_mode] ?? item.transport_mode}</Text>
                )}
                {item.distance_km != null && (
                  <Text style={s.meta}>{item.distance_km} كم</Text>
                )}
              </View>
              {item.notes ? <Text style={s.notes} numberOfLines={2}>{item.notes}</Text> : null}
            </TouchableOpacity>
          )
        }}
      />
    </View>
  )
}

const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: colors.gray[50] },
  header:      { backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 12, paddingHorizontal: 16,
                 flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:     { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText: { color: colors.white, fontSize: fontSizes.lg },
  headerTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  addBtn:      { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.amber[500],
                 alignItems: 'center', justifyContent: 'center' },
  addBtnText:  { color: colors.white, fontSize: 22, lineHeight: 28, fontWeight: '300' },

  center:      { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyEmoji:  { fontSize: 48, marginBottom: 12 },
  emptyTitle:  { fontSize: fontSizes.base, color: colors.gray[500], marginBottom: 4 },
  emptyHint:   { fontSize: fontSizes.sm, color: colors.gray[400] },

  list:        { padding: 16, gap: 10 },
  card:        { backgroundColor: colors.white, borderRadius: 14, padding: 14,
                 borderWidth: 1, borderColor: colors.gray[100],
                 shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
                 shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  date:        { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[800] },
  cost:        { fontSize: fontSizes.sm, color: colors.green[600], fontWeight: '600' },
  purposes:    { fontSize: fontSizes.sm, color: colors.amber[600], fontWeight: '600', textAlign: 'right', marginBottom: 4 },
  metaRow:     { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginBottom: 2 },
  meta:        { fontSize: fontSizes.xs, color: colors.gray[400] },
  notes:       { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginTop: 4 },
})
