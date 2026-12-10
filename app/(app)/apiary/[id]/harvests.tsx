import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'

interface HarvestRow {
  harvest_id:   string
  harvest_date: string
  kg_total:     number
  price_per_kg: number | null
  notes:        string | null
}

export default function Harvests() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [harvests, setHarvests] = useState<HarvestRow[]>([])
  const [loading,  setLoading]  = useState(true)

  useFocusEffect(useCallback(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('harvests')
        .select('harvest_id, harvest_date, kg_total, price_per_kg, notes')
        .eq('apiary_id', id)
        .order('harvest_date', { ascending: false })
      setHarvests(data ?? [])
      setLoading(false)
    }
    load()
  }, [id]))

  const totalKg = harvests.reduce((sum, h) => sum + Number(h.kg_total ?? 0), 0)

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>محاصيل المنحل 🍯</Text>
          {!loading && harvests.length > 0 && (
            <Text style={s.headerSub}>الإجمالي: {totalKg.toFixed(1)} كغ</Text>
          )}
        </View>
        <Pressable
          style={s.addBtn}
          onPress={() => router.push(`/(app)/apiary/${id}/add-harvest`)}
        >
          <Text style={s.addBtnText}>＋</Text>
        </Pressable>
      </View>

      {loading && (
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      )}

      {!loading && harvests.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>🍯</Text>
          <Text style={s.emptyTitle}>لا توجد محاصيل بعد</Text>
          <Text style={s.emptyHint}>اضغط + لتسجيل أول حصاد</Text>
        </View>
      )}

      <FlatList
        data={harvests}
        keyExtractor={item => item.harvest_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const dateStr = formatDateAr(item.harvest_date)
          const totalValue = item.price_per_kg
            ? (Number(item.kg_total) * Number(item.price_per_kg)).toFixed(0)
            : null

          return (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.75}
              onPress={() => router.push(`/(app)/apiary/${id}/edit-harvest?harvestId=${item.harvest_id}`)}
            >
              <View style={s.cardTop}>
                <Text style={s.date}>{dateStr}</Text>
                <Text style={s.kg}>{Number(item.kg_total).toFixed(1)} كغ 🍯</Text>
              </View>
              {item.price_per_kg != null && (
                <View style={s.priceRow}>
                  <Text style={s.priceLabel}>سعر الكيلو: {item.price_per_kg} ل.س</Text>
                  {totalValue && <Text style={s.totalVal}>الإجمالي: {totalValue} ل.س</Text>}
                </View>
              )}
              {item.notes ? <Text style={s.notes} numberOfLines={2}>{item.notes}</Text> : null}
              <Pressable
                style={s.estBtn}
                onPress={() => router.push(`/(app)/apiary/${id}/harvest-estimate?harvestId=${item.harvest_id}`)}
              >
                <Text style={s.estBtnText}>تقدير حسب الخلية 📊</Text>
              </Pressable>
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
  headerCenter:{ flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  headerSub:   { fontSize: fontSizes.xs, color: colors.amber[300], marginTop: 2 },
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
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  date:        { fontSize: fontSizes.sm, color: colors.gray[500] },
  kg:          { fontSize: fontSizes.lg, fontWeight: '800', color: colors.amber[600] },
  priceRow:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  priceLabel:  { fontSize: fontSizes.xs, color: colors.gray[400] },
  totalVal:    { fontSize: fontSizes.xs, color: colors.green[600], fontWeight: '600' },
  notes:       { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginTop: 4 },
  estBtn:      { backgroundColor: colors.amber[100], borderRadius: 10, paddingVertical: 8,
                 alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: colors.amber[400] },
  estBtnText:  { fontSize: fontSizes.xs, color: colors.amber[600], fontWeight: '700' },
})
