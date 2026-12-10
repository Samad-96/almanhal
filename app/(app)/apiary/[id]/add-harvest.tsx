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

const QUALITY_OPTIONS = [
  { value: 'premium', label: 'ممتاز'   },
  { value: 'good',    label: 'جيد'     },
  { value: 'average', label: 'متوسط'   },
]

export default function AddHarvest() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()  // apiary_id
  const { session } = useAuth()

  const [harvestDate, setHarvestDate] = useState(todayISO())
  const [kgTotal,     setKgTotal]     = useState('')
  const [pricePerKg,  setPricePerKg]  = useState('')
  const [quality,     setQuality]     = useState<string | null>(null)
  const [notes,       setNotes]       = useState('')
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  async function save() {
    if (!harvestDate.trim()) { setError('التاريخ مطلوب');         return }
    if (!kgTotal.trim())     { setError('الكمية بالكيلو مطلوبة'); return }
    setSaving(true); setError(null)

    const { error: err } = await supabase.from('harvests').insert({
      user_id:      session!.user.id,
      apiary_id:    id,
      harvest_date: harvestDate.trim(),
      kg_total:     parseFloat(kgTotal),
      price_per_kg: pricePerKg ? parseFloat(pricePerKg) : null,
      notes:        notes.trim() || null,
    })

    if (err) { setError(err.message); setSaving(false); return }
    router.back()
  }

  const totalValue = kgTotal && pricePerKg
    ? (parseFloat(kgTotal) * parseFloat(pricePerKg)).toFixed(0)
    : null

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.root}>

        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>تسجيل حصاد 🍯</Text>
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

          {/* Quality */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>جودة العسل</Text>
              <View style={cr.row}>
                {QUALITY_OPTIONS.map(o => {
                  const active = quality === o.value
                  return (
                    <Pressable
                      key={o.value}
                      style={[cr.chip, active && cr.chipActive]}
                      onPress={() => setQuality(active ? null : o.value)}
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
                placeholder="نوع العسل، لون، رائحة..." placeholderTextColor={colors.gray[400]}
                textAlign="right" multiline numberOfLines={3}
              />
            </View>
          </View>

          {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}

          <Pressable style={[s.saveBtn, saving && s.saveBtnDisabled]} onPress={save} disabled={saving}>
            {saving
              ? <ActivityIndicator color={colors.white} />
              : <Text style={s.saveBtnText}>حفظ الحصاد</Text>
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
