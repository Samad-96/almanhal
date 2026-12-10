import { useEffect, useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

const METHOD_OPTIONS = [
  { value: 'strip',   label: 'شرائط' },
  { value: 'spray',   label: 'رش'    },
  { value: 'dribble', label: 'تقطير' },
  { value: 'feed',    label: 'تغذية' },
  { value: 'other',   label: 'أخرى'  },
]

export default function EditTreatment() {
  const router = useRouter()
  const { id, treatmentId } = useLocalSearchParams<{ id: string; treatmentId: string }>()

  const [treatedAt,    setTreatedAt]    = useState('')
  const [productName,  setProductName]  = useState('')
  const [dosage,       setDosage]       = useState('')
  const [method,       setMethod]       = useState<string | null>(null)
  const [durationDays, setDurationDays] = useState('')
  const [cost,         setCost]         = useState('')
  const [notes,        setNotes]        = useState('')
  const [loading,      setLoading]      = useState(true)
  const [saving,       setSaving]       = useState(false)
  const [error,        setError]        = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('health_treatments')
        .select('treated_at, product_name, dosage, method, duration_days, cost, notes')
        .eq('treatment_id', treatmentId)
        .single()
      if (data) {
        setTreatedAt(data.treated_at ?? '')
        setProductName(data.product_name ?? '')
        setDosage(data.dosage ?? '')
        setMethod(data.method ?? null)
        setDurationDays(data.duration_days != null ? String(data.duration_days) : '')
        setCost(data.cost != null ? String(data.cost) : '')
        setNotes(data.notes ?? '')
      }
      setLoading(false)
    }
    load()
  }, [treatmentId])

  async function save() {
    if (!treatedAt.trim())   { setError('التاريخ مطلوب');    return }
    if (!productName.trim()) { setError('اسم المنتج مطلوب'); return }
    setSaving(true); setError(null)

    const { error: err } = await supabase
      .from('health_treatments')
      .update({
        treated_at:    treatedAt.trim(),
        product_name:  productName.trim(),
        dosage:        dosage.trim()  || null,
        method,
        duration_days: durationDays ? parseInt(durationDays, 10) : null,
        cost:          cost          ? parseFloat(cost)           : null,
        notes:         notes.trim()  || null,
      })
      .eq('treatment_id', treatmentId)

    if (err) { setError(err.message); setSaving(false); return }
    router.back()
  }

  if (loading) return (
    <View style={s.center}>
      <ActivityIndicator color={colors.amber[500]} size="large" />
    </View>
  )

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.root}>

        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>تعديل العلاج ✏️</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Date */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>تاريخ العلاج</Text>
              <DateInput value={treatedAt} onChange={setTreatedAt} />
            </View>
          </View>

          {/* Product details */}
          <View style={s.card}>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>المنتج / الدواء *</Text>
              <TextInput
                style={s.input} value={productName} onChangeText={setProductName}
                placeholder="مثال: حامض الأوكساليك" placeholderTextColor={colors.gray[400]}
                textAlign="right"
              />
            </View>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>الجرعة</Text>
              <TextInput
                style={s.input} value={dosage} onChangeText={setDosage}
                placeholder="مثال: 50 مل" placeholderTextColor={colors.gray[400]}
                textAlign="right"
              />
            </View>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>مدة العلاج (أيام)</Text>
              <TextInput
                style={s.input} value={durationDays} onChangeText={setDurationDays}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="number-pad"
              />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>التكلفة (ل.س)</Text>
              <TextInput
                style={s.input} value={cost} onChangeText={setCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
          </View>

          {/* Method */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>طريقة التطبيق</Text>
              <View style={cr.row}>
                {METHOD_OPTIONS.map(o => {
                  const active = method === o.value
                  return (
                    <Pressable key={o.value} style={[cr.chip, active && cr.chipActive]}
                      onPress={() => setMethod(active ? null : o.value)}>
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
                placeholder="أي ملاحظات..." placeholderTextColor={colors.gray[400]}
                textAlign="right" multiline numberOfLines={3}
              />
            </View>
          </View>

          {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}

          <Pressable style={[s.saveBtn, saving && s.saveBtnDisabled]} onPress={save} disabled={saving}>
            {saving
              ? <ActivityIndicator color={colors.white} />
              : <Text style={s.saveBtnText}>حفظ التعديلات</Text>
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
  center:          { flex: 1, backgroundColor: colors.gray[50], alignItems: 'center', justifyContent: 'center' },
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
