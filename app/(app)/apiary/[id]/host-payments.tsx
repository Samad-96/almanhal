import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'

interface PaymentRow {
  payment_id:  string
  paid_on:     string
  amount:      number
  period_from: string | null
  period_to:   string | null
  notes:       string | null
}

export default function HostPayments() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [loading,  setLoading]  = useState(true)

  useFocusEffect(useCallback(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('host_payments')
        .select('payment_id, paid_on, amount, period_from, period_to, notes')
        .eq('apiary_id', id)
        .order('paid_on', { ascending: false })
      setPayments(data ?? [])
      setLoading(false)
    }
    load()
  }, [id]))

  const total = payments.reduce((sum, p) => sum + Number(p.amount), 0)

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>دفعات صاحب الأرض 🏡</Text>
          {!loading && payments.length > 0 && (
            <Text style={s.headerSub}>الإجمالي: {total.toFixed(0)} ل.س</Text>
          )}
        </View>
        <Pressable
          style={s.addBtn}
          onPress={() => router.push(`/(app)/apiary/${id}/add-host-payment`)}
        >
          <Text style={s.addBtnText}>＋</Text>
        </Pressable>
      </View>

      {loading && (
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      )}

      {!loading && payments.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>🏡</Text>
          <Text style={s.emptyTitle}>لا توجد دفعات بعد</Text>
          <Text style={s.emptyHint}>اضغط + لتسجيل دفعة</Text>
        </View>
      )}

      <FlatList
        data={payments}
        keyExtractor={item => item.payment_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const paidStr = formatDateAr(item.paid_on)
          const periodStr = item.period_from && item.period_to
            ? `${item.period_from} ← ${item.period_to}`
            : null

          return (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.75}
              onPress={() => router.push(`/(app)/apiary/${id}/edit-host-payment?paymentId=${item.payment_id}`)}
            >
              <View style={s.cardTop}>
                <Text style={s.date}>{paidStr}</Text>
                <Text style={s.amount}>{Number(item.amount).toFixed(0)} ل.س</Text>
              </View>
              {periodStr && <Text style={s.period}>الفترة: {periodStr}</Text>}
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
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  date:        { fontSize: fontSizes.sm, color: colors.gray[500] },
  amount:      { fontSize: fontSizes.base, fontWeight: '800', color: colors.gray[900] },
  period:      { fontSize: fontSizes.xs, color: colors.amber[600], textAlign: 'right', marginBottom: 4 },
  notes:       { fontSize: fontSizes.xs, color: colors.gray[400], textAlign: 'right', marginTop: 4 },
})
