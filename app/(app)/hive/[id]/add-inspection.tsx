import { useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Switch,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { useAuth } from '../../../../contexts/AuthContext'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

// ─── Option sets ──────────────────────────────────────────────────────────────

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
  { value: 'full',    label: 'ممتلئة'  },
  { value: 'partial', label: 'متوسطة'  },
  { value: 'low',     label: 'منخفضة'  },
  { value: 'empty',   label: 'فارغة'   },
]

const STRENGTH_OPTIONS = [
  { value: 'strong', label: 'قوية'    },
  { value: 'medium', label: 'متوسطة'  },
  { value: 'weak',   label: 'ضعيفة'   },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayISO() {
  return new Date().toISOString().split('T')[0]
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AddInspection() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()

  const [checkDate,   setCheckDate]   = useState(todayISO())
  const [health,      setHealth]      = useState<number | null>(null)
  const [queenSeen,   setQueenSeen]   = useState(false)
  const [broodFrames, setBroodFrames] = useState('')
  const [stores,      setStores]      = useState<string | null>(null)
  const [strength,    setStrength]    = useState<string | null>(null)
  const [varroa,      setVarroa]      = useState<string | null>(null)
  const [notes,       setNotes]       = useState('')
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  async function save() {
    if (!checkDate.trim()) { setError('التاريخ مطلوب'); return }
    setSaving(true)
    setError(null)

    // capture current apiary so the inspection is correctly attributed even if hive moves later
    const { data: hiveData } = await supabase
      .from('hives').select('apiary_id').eq('hive_id', id).single()

    const { error: err } = await supabase.from('inspections').insert({
      user_id:             session!.user.id,
      hive_id:             id,
      apiary_id:           hiveData?.apiary_id ?? null,
      check_date:          checkDate.trim(),
      overall_health:      health,
      queen_seen:          queenSeen,
      brood_pattern:       broodFrames.trim() || null,
      honey_stores:        stores,
      population_strength: strength,
      varroa_count:        varroa ? parseInt(varroa, 10) : null,
      notes:               notes.trim() || null,
    })

    if (err) { setError(err.message); setSaving(false); return }
    router.back()
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={s.root}>

        {/* Header */}
        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>فحص جديد</Text>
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
                  style={[
                    s.chip,
                    health === o.value && { backgroundColor: o.color + '22', borderColor: o.color },
                  ]}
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
              value={queenSeen}
              onValueChange={setQueenSeen}
              trackColor={{ false: colors.gray[200], true: colors.amber[400] }}
              thumbColor={colors.white}
            />
            <Text style={s.switchLabel}>الملكة موجودة 👑</Text>
          </View>

          {/* Brood frames */}
          <View style={s.card}>
            <Text style={s.fieldLabel}>عدد براويز الحضنة</Text>
            <TextInput
              style={s.input}
              value={broodFrames}
              onChangeText={setBroodFrames}
              placeholder="مثال: 10"
              placeholderTextColor={colors.gray[400]}
              textAlign="right"
              keyboardType="number-pad"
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
              style={[s.input, s.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="أي ملاحظات إضافية..."
              placeholderTextColor={colors.gray[400]}
              textAlign="right"
              multiline
              numberOfLines={4}
            />
          </View>

          {error && (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Pressable
            style={[s.saveBtn, saving && s.saveBtnDisabled]}
            onPress={save}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator color={colors.white} />
              : <Text style={s.saveBtnText}>حفظ الفحص</Text>
            }
          </Pressable>

          <View style={{ height: 32 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

// ─── Chip row helper ──────────────────────────────────────────────────────────

function ChipRow({
  options, value, onChange,
}: {
  options: { value: string; label: string }[]
  value: string | null
  onChange: (v: string | null) => void
}) {
  return (
    <View style={cr.row}>
      {options.map(o => {
        const active = value === o.value
        return (
          <Pressable
            key={o.value}
            style={[cr.chip, active && cr.chipActive]}
            onPress={() => onChange(active ? null : o.value)}
          >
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

  // Header
  header:          {
    backgroundColor: colors.gray[900],
    paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn:         { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText:     { color: colors.white, fontSize: fontSizes.lg },
  headerTitle:     { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },

  // Body
  body:            { padding: 16, gap: 12 },
  card:            {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[100],
  },
  row:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  // Fields
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  sectionLabel:    { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right', marginBottom: 12 },
  input:           { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 4 },
  textArea:        { minHeight: 80, textAlignVertical: 'top' },
  switchLabel:     { fontSize: fontSizes.base, color: colors.gray[800], fontWeight: '600' },

  // Health chips (vertical)
  chipCol:         { gap: 8 },
  chip:            {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent',
  },
  chipText:        { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right' },

  // Error / save
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
