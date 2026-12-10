import { useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { useAuth } from '../../../../contexts/AuthContext'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

function todayISO() { return new Date().toISOString().split('T')[0] }

const CATEGORY_OPTIONS = [
  { value: 'queen',      label: 'ملكة 👑'       },
  { value: 'swarm_buy',  label: 'طرود 🐝'       },
  { value: 'box',        label: 'صندوق 📦'      },
  { value: 'frames_wax', label: 'إطارات وشمع 🖼️' },
  { value: 'wax',        label: 'شمع 🕯️'       },
  { value: 'tools',      label: 'أدوات 🔧'      },
  { value: 'feeding',    label: 'تغذية 🍬'      },
]

export default function AddExpense() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()

  const [expenseDate, setExpenseDate] = useState(todayISO())
  const [category,    setCategory]    = useState<string | null>(null)
  const [amount,      setAmount]      = useState('')
  const [notes,       setNotes]       = useState('')
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  async function save() {
    if (!expenseDate.trim()) { setError('التاريخ مطلوب');    return }
    if (!category)           { setError('اختر نوع المصروف'); return }
    if (!amount.trim())      { setError('المبلغ مطلوب');     return }
    setSaving(true); setError(null)

    // fetch hive's current apiary so we can attribute the cost correctly
    const { data: hiveData } = await supabase
      .from('hives').select('apiary_id').eq('hive_id', id).single()

    const { error: err } = await supabase.from('hive_expenses').insert({
      user_id:      session!.user.id,
      hive_id:      id,
      apiary_id:    hiveData?.apiary_id ?? null,
      expense_date: expenseDate.trim(),
      category,
      amount:       parseFloat(amount),
      notes:        notes.trim() || null,
    })

    if (err) { setError(err.message); setSaving(false); return }
    router.back()
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.root}>

        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>مصروف جديد 💰</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Date + Amount */}
          <View style={s.card}>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>التاريخ</Text>
              <DateInput value={expenseDate} onChange={setExpenseDate} />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>المبلغ (ل.س) *</Text>
              <TextInput
                style={s.input} value={amount} onChangeText={setAmount}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
          </View>

          {/* Category */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>نوع المصروف *</Text>
              <View style={cr.row}>
                {CATEGORY_OPTIONS.map(o => {
                  const active = category === o.value
                  return (
                    <Pressable
                      key={o.value}
                      style={[cr.chip, active && cr.chipActive]}
                      onPress={() => setCategory(active ? null : o.value)}
                    >
                      <Text style={[cr.text, active && cr.textActive]}>{o.label}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          </View>

          {/* Notes */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>ملاحظات</Text>
              <TextInput
                style={[s.input, s.textArea]} value={notes} onChangeText={setNotes}
                placeholder="أي تفاصيل..." placeholderTextColor={colors.gray[400]}
                textAlign="right" multiline numberOfLines={3}
              />
            </View>
          </View>

          {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}

          <Pressable style={[s.saveBtn, saving && s.saveBtnDisabled]} onPress={save} disabled={saving}>
            {saving
              ? <ActivityIndicator color={colors.white} />
              : <Text style={s.saveBtnText}>حفظ المصروف</Text>
            }
          </Pressable>

          <View style={{ height: 32 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

const cr = StyleSheet.create({
  row:        { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', marginTop: 8 },
  chip:       { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent' },
  chipActive: { backgroundColor: colors.amber[100], borderColor: colors.amber[500] },
  text:       { fontSize: fontSizes.sm, color: colors.gray[500] },
  textActive: { color: colors.amber[600], fontWeight: '700' },
})

const s = StyleSheet.create({
  root:            { flex: 1, backgroundColor: colors.gray[50] },
  header:          { backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16,
                     flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:         { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText:     { color: colors.white, fontSize: fontSizes.lg },
  headerTitle:     { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  body:            { padding: 16, gap: 12 },
  card:            { backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 16,
                     borderWidth: 1, borderColor: colors.gray[100] },
  fieldWrap:       { paddingVertical: 14 },
  border:          { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  input:           { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 2 },
  textArea:        { minHeight: 70, textAlignVertical: 'top' },
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
