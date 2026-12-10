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

export default function AddHostPayment() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()  // apiary_id
  const { session } = useAuth()

  const [paidOn,      setPaidOn]      = useState(todayISO())
  const [amount,      setAmount]      = useState('')
  const [periodFrom,  setPeriodFrom]  = useState('')
  const [periodTo,    setPeriodTo]    = useState('')
  const [notes,       setNotes]       = useState('')
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  async function save() {
    if (!paidOn.trim()) { setError('تاريخ الدفع مطلوب'); return }
    if (!amount.trim()) { setError('المبلغ مطلوب');       return }
    setSaving(true); setError(null)

    const { error: err } = await supabase.from('host_payments').insert({
      user_id:     session!.user.id,
      apiary_id:   id,
      paid_on:     paidOn.trim(),
      amount:      parseFloat(amount),
      period_from: periodFrom.trim() || null,
      period_to:   periodTo.trim()   || null,
      notes:       notes.trim()      || null,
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
          <Text style={s.headerTitle}>دفعة لصاحب الأرض 🏡</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Date + Amount */}
          <View style={s.card}>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>تاريخ الدفع</Text>
              <DateInput value={paidOn} onChange={setPaidOn} />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>المبلغ المدفوع (ل.س) *</Text>
              <TextInput
                style={s.input} value={amount} onChangeText={setAmount}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
          </View>

          {/* Period covered */}
          <View style={s.card}>
            <Text style={s.sectionHint}>الفترة التي تغطيها هذه الدفعة (اختياري)</Text>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>من تاريخ</Text>
              <DateInput value={periodFrom} onChange={setPeriodFrom} optional />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>إلى تاريخ</Text>
              <DateInput value={periodTo} onChange={setPeriodTo} optional />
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
              : <Text style={s.saveBtnText}>حفظ الدفعة</Text>
            }
          </Pressable>

          <View style={{ height: 32 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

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
  sectionHint:     { fontSize: fontSizes.xs, color: colors.gray[400], textAlign: 'right', paddingTop: 12 },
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
