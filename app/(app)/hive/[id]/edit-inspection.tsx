import { useEffect, useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Switch,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

// dad's 4-level scale (session 01): stored as 5/4/3/2, legacy 1 treated as ضعيفة
const HEALTH_OPTIONS = [
  { value: 5, label: 'ممتازة', color: colors.green[700] },
  { value: 4, label: 'جيدة',   color: colors.green[600] },
  { value: 3, label: 'وسط',    color: colors.amber[500] },
  { value: 2, label: 'ضعيفة',  color: colors.red[500]   },
]

// varroa recorded as 3 levels (session 01), stored in varroa_count as 1/2/3
const VARROA_OPTIONS = [
  { value: '1', label: 'خفيفة'  },
  { value: '2', label: 'متوسطة' },
  { value: '3', label: 'كثيرة'  },
]

const STORES_OPTIONS = [
  { value: 'full',    label: 'ممتلئة' },
  { value: 'partial', label: 'متوسطة' },
  { value: 'low',     label: 'منخفضة' },
  { value: 'empty',   label: 'فارغة'  },
]

const STRENGTH_OPTIONS = [
  { value: 'strong', label: 'قوية'   },
  { value: 'medium', label: 'متوسطة' },
  { value: 'weak',   label: 'ضعيفة'  },
]

export default function EditInspection() {
  const router = useRouter()
  const { id, inspectionId } = useLocalSearchParams<{ id: string; inspectionId: string }>()

  const [checkDate,   setCheckDate]   = useState('')
  const [health,      setHealth]      = useState<number | null>(null)
  const [queenSeen,   setQueenSeen]   = useState(false)
  const [broodFrames, setBroodFrames] = useState('')
  const [stores,      setStores]      = useState<string | null>(null)
  const [strength,    setStrength]    = useState<string | null>(null)
  const [varroa,      setVarroa]      = useState<string | null>(null)
  const [notes,       setNotes]       = useState('')
  const [loading,     setLoading]     = useState(true)
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('inspections')
        .select('check_date, overall_health, queen_seen, brood_pattern, honey_stores, population_strength, varroa_count, notes')
        .eq('inspection_id', inspectionId)
        .single()
      if (data) {
        setCheckDate(data.check_date ?? '')
        // legacy 1 (سيئة جداً) folds into the new lowest level ضعيفة (2)
        setHealth(data.overall_health === 1 ? 2 : data.overall_health ?? null)
        setQueenSeen(data.queen_seen ?? false)
        // brood_pattern now holds the brood-frame count; legacy good/fair/poor shows empty
        setBroodFrames(/^\d+$/.test(data.brood_pattern ?? '') ? data.brood_pattern : '')
        setStores(data.honey_stores ?? null)
        setStrength(data.population_strength ?? null)
        // varroa levels 1–3; legacy raw counts outside that range show unselected
        setVarroa([1, 2, 3].includes(data.varroa_count) ? String(data.varroa_count) : null)
        setNotes(data.notes ?? '')
      }
      setLoading(false)
    }
    load()
  }, [inspectionId])

  async function save() {
    if (!checkDate.trim()) { setError('التاريخ مطلوب'); return }
    setSaving(true); setError(null)

    const { error: err } = await supabase
      .from('inspections')
      .update({
        check_date:          checkDate.trim(),
        overall_health:      health,
        queen_seen:          queenSeen,
        brood_pattern:       broodFrames.trim() || null,
        honey_stores:        stores,
        population_strength: strength,
        varroa_count:        varroa ? parseInt(varroa, 10) : null,
        notes:               notes.trim() || null,
      })
      .eq('inspection_id', inspectionId)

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
          <Text style={s.headerTitle}>تعديل الفحص ✏️</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Date */}
          <View style={s.card}>
            <Text style={s.fieldLabel}>تاريخ الفحص</Text>
            <DateInput value={checkDate} onChange={setCheckDate} />
          </View>

          {/* Overall health */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>الصحة العامة</Text>
            <View style={s.chipCol}>
              {HEALTH_OPTIONS.map(o => (
                <Pressable
                  key={o.value}
                  style={[s.chip, health === o.value && { backgroundColor: o.color + '22', borderColor: o.color }]}
                  onPress={() => setHealth(health === o.value ? null : o.value)}
                >
                  <Text style={[s.chipText, health === o.value && { color: o.color, fontWeight: '700' }]}>
                    {o.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Queen seen */}
          <View style={[s.card, s.row]}>
            <Switch
              value={queenSeen} onValueChange={setQueenSeen}
              trackColor={{ false: colors.gray[200], true: colors.amber[400] }}
              thumbColor={colors.white}
            />
            <Text style={s.switchLabel}>الملكة موجودة 👑</Text>
          </View>

          {/* Brood frames */}
          <View style={s.card}>
            <Text style={s.fieldLabel}>عدد براويز الحضنة</Text>
            <TextInput
              style={s.input} value={broodFrames} onChangeText={setBroodFrames}
              placeholder="مثال: 10" placeholderTextColor={colors.gray[400]}
              textAlign="right" keyboardType="number-pad"
            />
          </View>

          {/* Honey stores */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>مخزون العسل</Text>
            <ChipRow options={STORES_OPTIONS} value={stores} onChange={setStores} />
          </View>

          {/* Population strength */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>قوة الشعبة</Text>
            <ChipRow options={STRENGTH_OPTIONS} value={strength} onChange={setStrength} />
          </View>

          {/* Varroa level */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>الفاروا (اختياري)</Text>
            <ChipRow options={VARROA_OPTIONS} value={varroa} onChange={setVarroa} />
          </View>

          {/* Notes */}
          <View style={s.card}>
            <Text style={s.fieldLabel}>ملاحظات (اختياري)</Text>
            <TextInput
              style={[s.input, s.textArea]} value={notes} onChangeText={setNotes}
              placeholder="أي ملاحظات إضافية..." placeholderTextColor={colors.gray[400]}
              textAlign="right" multiline numberOfLines={4}
            />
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

function ChipRow({ options, value, onChange }: {
  options: { value: string; label: string }[]
  value: string | null
  onChange: (v: string | null) => void
}) {
  return (
    <View style={cr.row}>
      {options.map(o => {
        const active = value === o.value
        return (
          <Pressable key={o.value} style={[cr.chip, active && cr.chipActive]}
            onPress={() => onChange(active ? null : o.value)}>
            <Text style={[cr.text, active && cr.textActive]}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const cr = StyleSheet.create({
  row:        { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' },
  chip:       { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent' },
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
  card:            { backgroundColor: colors.white, borderRadius: 16, padding: 16,
                     borderWidth: 1, borderColor: colors.gray[100] },
  row:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  sectionLabel:    { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right', marginBottom: 12 },
  input:           { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 4 },
  textArea:        { minHeight: 80, textAlignVertical: 'top' },
  switchLabel:     { fontSize: fontSizes.base, color: colors.gray[800], fontWeight: '600' },
  chipCol:         { gap: 8 },
  chip:            { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12,
                     backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent' },
  chipText:        { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right' },
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
