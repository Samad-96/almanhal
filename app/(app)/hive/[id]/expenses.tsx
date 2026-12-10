import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'

interface ExpenseRow {
  expense_id:   string
  expense_date: string
  category:     string
  amount:       number
  notes:        string | null
}

const CATEGORY_LABEL: Record<string, string> = {
  queen:      'ملكة 👑',
  swarm_buy:  'طرود 🐝',
  box:        'صندوق 📦',
  frames_wax: 'إطارات وشمع 🖼️',
  wax:        'شمع 🕯️',
  tools:      'أدوات 🔧',
  feeding:    'تغذية 🍬',
}

export default function Expenses() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [expenses, setExpenses] = useState<ExpenseRow[]>([])
  const [loading,  setLoading]  = useState(true)

  useFocusEffect(useCallback(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('hive_expenses')
        .select('expense_id, expense_date, category, amount, notes')
        .eq('hive_id', id)
        .order('expense_date', { ascending: false })
      setExpenses(data ?? [])
      setLoading(false)
    }
    load()
  }, [id]))

  const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0)

  return (
    <View style={s.root}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>مصاريف الخلية 💰</Text>
          {!loading && expenses.length > 0 && (
            <Text style={s.headerSub}>الإجمالي: {total.toFixed(0)} ل.س</Text>
          )}
        </View>
        <Pressable
          style={s.addBtn}
          onPress={() => router.push(`/(app)/hive/${id}/add-expense`)}
        >
          <Text style={s.addBtnText}>＋</Text>
        </Pressable>
      </View>

      {loading && (
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      )}

      {!loading && expenses.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>💰</Text>
          <Text style={s.emptyTitle}>لا توجد مصاريف بعد</Text>
          <Text style={s.emptyHint}>اضغط + لإضافة مصروف</Text>
        </View>
      )}

      <FlatList
        data={expenses}
        keyExtractor={item => item.expense_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const dateStr = formatDateAr(item.expense_date)
          return (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.75}
              onPress={() => router.push(`/(app)/hive/${id}/edit-expense?expenseId=${item.expense_id}`)}
            >
              <View style={s.cardTop}>
                <Text style={s.date}>{dateStr}</Text>
                <Text style={s.amount}>{Number(item.amount).toFixed(0)} ل.س</Text>
              </View>
              <Text style={s.category}>{CATEGORY_LABEL[item.category] ?? item.category}</Text>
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
  amount:      { fontSize: fontSizes.base, fontWeight: '700', color: colors.gray[900] },
  category:    { fontSize: fontSizes.sm, color: colors.amber[600], fontWeight: '600', textAlign: 'right', marginBottom: 2 },
  notes:       { fontSize: fontSizes.xs, color: colors.gray[400], textAlign: 'right', marginTop: 4 },
})
