import { useEffect, useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Switch,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

const TRANSPORT_OPTIONS = [
  { value: 'car',    label: 'سيارة 🚗'   },
  { value: 'public', label: 'مواصلات 🚌' },
  { value: 'walk',   label: 'مشياً 🚶'   },
]

export default function EditVisit() {
  const router = useRouter()
  const { id, visitId } = useLocalSearchParams<{ id: string; visitId: string }>()

  const [visitDate,         setVisitDate]         = useState('')
  const [transportMode,     setTransportMode]     = useState<string | null>(null)
  const [purposeInspection, setPurposeInspection] = useState(false)
  const [purposeTreatment,  setPurposeTreatment]  = useState(false)
  const [purposeHarvest,    setPurposeHarvest]    = useState(false)
  const [purposeOther,      setPurposeOther]      = useState(false)
  const [transportCost,     setTransportCost]     = useState('')
  const [supplyCost,        setSupplyCost]        = useState('')
  const [distanceKm,        setDistanceKm]        = useState('')
  const [notes,             setNotes]             = useState('')
  const [loading,           setLoading]           = useState(true)
  const [saving,            setSaving]            = useState(false)
  const [error,             setError]             = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('visit_logs')
        .select('visit_date, transport_mode, purpose_inspection, purpose_treatment, purpose_harvest, purpose_other, transport_cost, supply_cost, distance_km, notes')
        .eq('visit_id', visitId)
        .single()
      if (data) {
        setVisitDate(data.visit_date ?? '')
        setTransportMode(data.transport_mode ?? null)
        setPurposeInspection(data.purpose_inspection ?? false)
        setPurposeTreatment(data.purpose_treatment ?? false)
        setPurposeHarvest(data.purpose_harvest ?? false)
        setPurposeOther(data.purpose_other ?? false)
        setTransportCost(data.transport_cost != null ? String(data.transport_cost) : '')
        setSupplyCost(data.supply_cost != null ? String(data.supply_cost) : '')
        setDistanceKm(data.distance_km != null ? String(data.distance_km) : '')
        setNotes(data.notes ?? '')
      }
      setLoading(false)
    }
    load()
  }, [visitId])

  async function save() {
    if (!visitDate.trim()) { setError('التاريخ مطلوب'); return }
    setSaving(true); setError(null)

    const { error: err } = await supabase
      .from('visit_logs')
      .update({
        visit_date:         visitDate.trim(),
        transport_mode:     transportMode,
        purpose_inspection: purposeInspection,
        purpose_treatment:  purposeTreatment,
        purpose_harvest:    purposeHarvest,
        purpose_other:      purposeOther,
        transport_cost:     transportCost ? parseFloat(transportCost) : null,
        supply_cost:        supplyCost    ? parseFloat(supplyCost)    : null,
        distance_km:        distanceKm    ? parseFloat(distanceKm)    : null,
        notes:              notes.trim()  || null,
      })
      .eq('visit_id', visitId)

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
          <Text style={s.headerTitle}>تعديل الزيارة ✏️</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Date */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>تاريخ الزيارة</Text>
              <DateInput value={visitDate} onChange={setVisitDate} />
            </View>
          </View>

          {/* Transport mode */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>وسيلة التنقل</Text>
              <View style={cr.row}>
                {TRANSPORT_OPTIONS.map(o => {
                  const active = transportMode === o.value
                  return (
                    <Pressable key={o.value} style={[cr.chip, active && cr.chipActive]}
                      onPress={() => setTransportMode(active ? null : o.value)}>
                      <Text style={[cr.text, active && cr.textActive]}>{o.label}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          </View>

          {/* Purposes */}
          <View style={s.card}>
            <Text style={s.sectionTitle}>الغرض من الزيارة</Text>
            <SwitchRow label="فحص الخلايا 📋" value={purposeInspection} onChange={setPurposeInspection} border />
            <SwitchRow label="علاج 💊"         value={purposeTreatment}  onChange={setPurposeTreatment}  border />
            <SwitchRow label="حصاد 🍯"         value={purposeHarvest}    onChange={setPurposeHarvest}    border />
            <SwitchRow label="أخرى"            value={purposeOther}      onChange={setPurposeOther}      />
          </View>

          {/* Costs */}
          <View style={s.card}>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>تكلفة التنقل (ل.س)</Text>
              <TextInput
                style={s.input} value={transportCost} onChangeText={setTransportCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
            <View style={[s.fieldWrap, s.border]}>
              <Text style={s.fieldLabel}>تكلفة المستلزمات (ل.س)</Text>
              <TextInput
                style={s.input} value={supplyCost} onChangeText={setSupplyCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>المسافة (كم)</Text>
              <TextInput
                style={s.input} value={distanceKm} onChangeText={setDistanceKm}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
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

function SwitchRow({
  label, value, onChange, border = false,
}: {
  label: string; value: boolean; onChange: (v: boolean) => void; border?: boolean
}) {
  return (
    <View style={[s.switchRow, border && s.border]}>
      <Text style={s.switchLabel}>{label}</Text>
      <Switch
        value={value} onValueChange={onChange}
        trackColor={{ false: colors.gray[200], true: colors.amber[400] }}
        thumbColor={colors.white}
      />
    </View>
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
  sectionTitle:    { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right', paddingTop: 14, marginBottom: 4 },
  fieldWrap:       { paddingVertical: 14 },
  border:          { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  input:           { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 2 },
  textArea:        { minHeight: 70, textAlignVertical: 'top' },
  switchRow:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  switchLabel:     { fontSize: fontSizes.base, color: colors.gray[800] },
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
