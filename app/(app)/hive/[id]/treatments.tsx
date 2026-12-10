import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'

interface TreatmentRow {
  treatment_id:  string
  treated_at:    string
  product_name:  string
  method:        string | null
  duration_days: number | null
  cost:          number | null
  notes:         string | null
}

const METHOD_LABEL: Record<string, string> = {
  strip:   'شرائط',
  spray:   'رش',
  dribble: 'تقطير',
  feed:    'تغذية',
  other:   'أخرى',
}

export default function Treatments() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [treatments, setTreatments] = useState<TreatmentRow[]>([])
  const [loading,    setLoading]    = useState(true)

  useFocusEffect(useCallback(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('health_treatments')
        .select('treatment_id, treated_at, product_name, method, duration_days, cost, notes')
        .eq('hive_id', id)
        .order('treated_at', { ascending: false })
      setTreatments(data ?? [])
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
        <Text style={s.headerTitle}>علاجات الخلية 💊</Text>
        <Pressable
          style={s.addBtn}
          onPress={() => router.push(`/(app)/hive/${id}/add-treatment`)}
        >
          <Text style={s.addBtnText}>＋</Text>
        </Pressable>
      </View>

      {loading && (
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      )}

      {!loading && treatments.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>💊</Text>
          <Text style={s.emptyTitle}>لا توجد علاجات بعد</Text>
          <Text style={s.emptyHint}>اضغط + لإضافة أول علاج</Text>
        </View>
      )}

      <FlatList
        data={treatments}
        keyExtractor={item => item.treatment_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const dateStr = formatDateAr(item.treated_at)
          return (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.75}
              onPress={() => router.push(`/(app)/hive/${id}/edit-treatment?treatmentId=${item.treatment_id}`)}
            >
              <View style={s.cardTop}>
                <Text style={s.date}>{dateStr}</Text>
                {item.cost != null && (
                  <Text style={s.cost}>{item.cost}</Text>
                )}
              </View>
              <Text style={s.product}>{item.product_name}</Text>
              <View style={s.metaRow}>
                {item.method      && <Text style={s.meta}>{METHOD_LABEL[item.method] ?? item.method}</Text>}
                {item.duration_days != null && <Text style={s.meta}>{item.duration_days} يوم</Text>}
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
  product:     { fontSize: fontSizes.base, color: colors.gray[900], fontWeight: '600', textAlign: 'right', marginBottom: 4 },
  metaRow:     { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginBottom: 2 },
  meta:        { fontSize: fontSizes.xs, color: colors.gray[400] },
  notes:       { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginTop: 4 },
})
