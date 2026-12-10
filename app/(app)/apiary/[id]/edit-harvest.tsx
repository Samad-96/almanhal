import { useEffect, useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

export default function EditHarvest() {
  const router = useRouter()
  const { id, harvestId } = useLocalSearchParams<{ id: string; harvestId: string }>()

  const [harvestDate, setHarvestDate] = useState('')
  const [kgTotal,     setKgTotal]     = useState('')
  const [pricePerKg,  setPricePerKg]  = useState('')
  const [notes,       setNotes]       = useState('')
  const [loading,     setLoading]     = useState(true)
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('harvests')
        .select('harvest_date, kg_total, price_per_kg, notes')
        .eq('harvest_id', harvestId)
        .single()
      if (data) {
        setHarvestDate(data.harvest_date ?? '')
        setKgTotal(data.kg_total != null ? String(data.kg_total) : '')
        setPricePerKg(data.price_per_kg != null ? String(data.price_per_kg) : '')
        setNotes(data.notes ?? '')
      }
      setLoading(false)
    }
    load()
  }, [harvestId])

  async function save() {
    if (!harvestDate.trim()) { setError('التاريخ مطلوب');         return }
    if (!kgTotal.trim())     { setError('الكمية بالكيلو مطلوبة'); return }
    setSaving(true); setError(null)

    const { error: err } = await supabase
      .from('harvests')
      .update({
        harvest_date: harvestDate.trim(),
        kg_total:     parseFloat(kgTotal),
        price_per_kg: pricePerKg ? parseFloat(pricePerKg) : null,
        notes:        notes.trim() || null,
      })
      .eq('harvest_id', harvestId)

    if (err) { setError(err.message); setSaving(false); return }
    router.back()
  }

  const totalValue = kgTotal && pricePerKg
    ? (parseFloat(kgTotal) * parseFloat(pricePerKg)).toFixed(0)
    : null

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
          <Text style={s.headerTitle}>تعديل الحصاد ✏️</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Date */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>تاريخ الحصاد</Text>
              <DateInput value={harvestDate} onChange={setHarvestDate} />
            </View>
          </View>

          {/* Quantity + Price */}
          <View style={s.card}>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>الكمية (كيلوغرام) *</Text>
              <TextInput
                style={s.input} value={kgTotal} onChangeText={setKgTotal}
                placeholder="0.0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>سعر الكيلو (ل.س) — اختياري</Text>
              <TextInput
                style={s.input} value={pricePerKg} onChangeText={setPricePerKg}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
          </View>

          {/* Total value preview */}
          {totalValue && (
            <View style={s.totalCard}>
              <Text style={s.totalLabel}>القيمة الإجمالية (ل.س)</Text>
              <Text style={s.totalValue}>{totalValue}</Text>
            </View>
          )}

          {/* Notes */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>ملاحظات</Text>
              <TextInput
                style={[s.input, s.textArea]} value={notes} onChangeText={setNotes}
                placeholder="نوع العسل، لون، رائحة..." placeholderTextColor={colors.gray[400]}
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
  totalCard:       { backgroundColor: colors.amber[50], borderRadius: 16, padding: 16,
                     borderWidth: 1, borderColor: colors.amber[200],
                     flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel:      { fontSize: fontSizes.sm, color: colors.amber[700] },
  totalValue:      { fontSize: fontSizes.lg, fontWeight: '800', color: colors.amber[600] },
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
