import { useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
  Switch, Alert,
} from 'react-native'
import { useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { supabase } from '../../../lib/supabase'
import { useAuth } from '../../../contexts/AuthContext'
import { colors, fontSizes } from '../../../lib/theme'
import { DateInput } from '../../../components/DateInput'

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTHS: { n: number; label: string }[] = [
  { n: 1,  label: 'كانون 2' },
  { n: 2,  label: 'شباط'    },
  { n: 3,  label: 'آذار'    },
  { n: 4,  label: 'نيسان'   },
  { n: 5,  label: 'أيار'    },
  { n: 6,  label: 'حزيران'  },
  { n: 7,  label: 'تموز'    },
  { n: 8,  label: 'آب'      },
  { n: 9,  label: 'أيلول'   },
  { n: 10, label: 'تشرين 1' },
  { n: 11, label: 'تشرين 2' },
  { n: 12, label: 'كانون 1' },
]

const FEE_FREQ_OPTIONS = [
  { value: 'one-time', label: 'مرة واحدة' },
  { value: 'monthly',  label: 'شهري'      },
  { value: 'seasonal', label: 'موسمي'     },
]

const PESTICIDE_OPTIONS = [
  { value: 'low',    label: 'منخفض' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high',   label: 'عالٍ'  },
]

const ROAD_OPTIONS = [
  { value: 'good',  label: 'جيد'         },
  { value: 'rough', label: 'وعر'         },
  { value: '4x4',   label: 'رباعي فقط'  },
]

// ─── Component ────────────────────────────────────────────────────────────────

export default function AddApiary() {
  const router      = useRouter()
  const { session } = useAuth()

  // ── Basic info
  const [name,        setName]        = useState('')
  const [region,      setRegion]      = useState('')
  const [targetFlora, setTargetFlora] = useState('')

  // ── Host info
  const [hostName,         setHostName]         = useState('')
  const [hostPhone,        setHostPhone]        = useState('')
  const [hostFeeAmount,    setHostFeeAmount]    = useState('')
  const [hostFeeFrequency, setHostFeeFrequency] = useState<string | null>(null)

  // ── GPS
  const [gpsLat,   setGpsLat]   = useState('')
  const [gpsLng,   setGpsLng]   = useState('')
  const [locating, setLocating] = useState(false)

  // ── Environment
  const [waterSource,   setWaterSource]   = useState(false)
  const [pesticideRisk, setPesticideRisk] = useState<string | null>(null)
  const [roadAccess,    setRoadAccess]    = useState<string | null>(null)

  // ── Bloom season
  const [bloomStart, setBloomStart] = useState<number | null>(null)
  const [bloomEnd,   setBloomEnd]   = useState<number | null>(null)

  // ── Campaign season (when hives are stationed here)
  const [seasonStart, setSeasonStart] = useState('')
  const [seasonEnd,   setSeasonEnd]   = useState('')

  // ── Status
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState<string | null>(null)

  // ── GPS capture
  async function captureGPS() {
    setLocating(true)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('تنبيه', 'يرجى السماح بالوصول إلى الموقع في إعدادات التطبيق')
        setLocating(false)
        return
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      })
      setGpsLat(loc.coords.latitude.toFixed(6))
      setGpsLng(loc.coords.longitude.toFixed(6))
    } catch {
      Alert.alert('خطأ', 'تعذّر الحصول على الموقع. حاول مرة أخرى.')
    }
    setLocating(false)
  }

  // ── Save
  async function save() {
    if (!name.trim()) { setError('اسم المنحل مطلوب'); return }
    setSaving(true)
    setError(null)

    const feeAmt = hostFeeAmount ? parseFloat(hostFeeAmount) : null

    const { error: err } = await supabase.from('apiaries').insert({
      user_id:             session!.user.id,
      name:                name.trim(),
      region:              region.trim()      || null,
      target_flora:        targetFlora.trim() || null,
      host_name:           hostName.trim()    || null,
      host_phone:          hostPhone.trim()   || null,
      host_fee_amount:     feeAmt,
      host_fee_frequency:  (feeAmt && feeAmt > 0) ? hostFeeFrequency : null,
      gps_lat:             gpsLat ? parseFloat(gpsLat) : null,
      gps_lng:             gpsLng ? parseFloat(gpsLng) : null,
      water_source:        waterSource || null,
      pesticide_risk:      pesticideRisk,
      flora_bloom_start:   bloomStart,
      flora_bloom_end:     bloomEnd,
      road_access:         roadAccess,
      season_start:        seasonStart.trim() || null,
      season_end:          seasonEnd.trim()   || null,
    })

    if (err) { setError(err.message); setSaving(false); return }
    router.back()
  }

  const hasFee = !!hostFeeAmount && parseFloat(hostFeeAmount) > 0

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={s.root}>

        {/* ── Header ── */}
        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>منحل جديد</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* ── 1. Basic info ── */}
          <SectionLabel text="معلومات أساسية" />
          <View style={s.card}>
            <Field
              label="اسم المنحل *"
              value={name}
              onChangeText={setName}
              placeholder="مثال: منحل الجبل"
            />
            <Field
              label="المنطقة"
              value={region}
              onChangeText={setRegion}
              placeholder="مثال: ريف إدلب"
            />
            <Field
              label="النباتات المستهدفة"
              value={targetFlora}
              onChangeText={setTargetFlora}
              placeholder="مثال: زهرة الزعتر"
              last
            />
          </View>

          {/* ── 2. Host info ── */}
          <SectionLabel text="معلومات صاحب الأرض" />
          <View style={s.card}>
            <Field
              label="اسم صاحب الأرض"
              value={hostName}
              onChangeText={setHostName}
              placeholder="اختياري"
            />
            <Field
              label="رقم الهاتف"
              value={hostPhone}
              onChangeText={setHostPhone}
              placeholder="اختياري"
              keyboardType="phone-pad"
            />
            <Field
              label="الأجر المتفق عليه (ل.س)"
              value={hostFeeAmount}
              onChangeText={setHostFeeAmount}
              placeholder="0 = مجاناً"
              keyboardType="decimal-pad"
              last={!hasFee}
            />
            {hasFee && (
              <View style={s.fieldWrap}>
                <Text style={s.fieldLabel}>دورية الدفع</Text>
                <ChipRow
                  options={FEE_FREQ_OPTIONS}
                  value={hostFeeFrequency}
                  onChange={setHostFeeFrequency}
                />
              </View>
            )}
          </View>

          {/* ── 3. GPS location ── */}
          <SectionLabel text="الموقع الجغرافي" />
          <View style={s.card}>
            <View style={s.gpsRow}>
              <Pressable
                style={[s.gpsBtn, locating && s.gpsBtnDisabled]}
                onPress={captureGPS}
                disabled={locating}
              >
                {locating
                  ? <ActivityIndicator color={colors.white} size="small" />
                  : <Text style={s.gpsBtnText}>📍 تحديد موقعي تلقائياً</Text>
                }
              </Pressable>
            </View>

            {(gpsLat && gpsLng) ? (
              <View style={s.coordsBox}>
                <Text style={s.coordsIcon}>✅</Text>
                <Text style={s.coordsText}>{gpsLat} ، {gpsLng}</Text>
                <Pressable onPress={() => { setGpsLat(''); setGpsLng('') }}>
                  <Text style={s.coordsClear}>✕</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={s.gpsHint}>
                اضغط الزر ليسجّل الهاتف موقع المنحل تلقائياً — لا تحتاج لكتابة أي أرقام
              </Text>
            )}
          </View>

          {/* ── 4. Environment ── */}
          <SectionLabel text="بيئة المنحل" />
          <View style={s.card}>
            {/* Water source */}
            <View style={[s.fieldWrap, s.switchRow, s.fieldBorder]}>
              <Text style={s.switchLabel}>مصدر ماء قريب 💧</Text>
              <Switch
                value={waterSource}
                onValueChange={setWaterSource}
                trackColor={{ false: colors.gray[200], true: colors.amber[400] }}
                thumbColor={colors.white}
              />
            </View>

            {/* Pesticide risk */}
            <View style={[s.fieldWrap, s.fieldBorder]}>
              <Text style={s.fieldLabel}>خطر المبيدات</Text>
              <ChipRow
                options={PESTICIDE_OPTIONS}
                value={pesticideRisk}
                onChange={setPesticideRisk}
              />
            </View>

            {/* Road access */}
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>جودة الطريق</Text>
              <ChipRow
                options={ROAD_OPTIONS}
                value={roadAccess}
                onChange={setRoadAccess}
              />
            </View>
          </View>

          {/* ── 5. Campaign season ── */}
          <SectionLabel text="موسم الإقامة 📅" />
          <View style={s.card}>
            <View style={[s.fieldWrap, s.fieldBorder]}>
              <Text style={s.fieldLabel}>تاريخ وصول الخلايا</Text>
              <DateInput value={seasonStart} onChange={setSeasonStart} />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>تاريخ المغادرة (اتركه فارغاً إن كان نشطاً)</Text>
              <DateInput value={seasonEnd} onChange={setSeasonEnd} optional />
            </View>
          </View>

          {/* ── 6. Bloom season ── */}
          <SectionLabel text="موسم الإزهار" />
          <View style={s.card}>
            <View style={[s.fieldWrap, s.fieldBorder]}>
              <Text style={s.fieldLabel}>شهر بداية الإزهار</Text>
              <MonthPicker value={bloomStart} onChange={setBloomStart} />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>شهر نهاية الإزهار</Text>
              <MonthPicker value={bloomEnd} onChange={setBloomEnd} />
            </View>
          </View>

          {/* ── Error + Save ── */}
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
              : <Text style={s.saveBtnText}>حفظ المنحل</Text>
            }
          </Pressable>

          <View style={{ height: 32 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionLabel({ text }: { text: string }) {
  return <Text style={s.sectionLabel}>{text}</Text>
}

function Field({
  label, value, onChangeText, placeholder, last = false,
  keyboardType = 'default',
}: {
  label: string
  value: string
  onChangeText: (t: string) => void
  placeholder?: string
  last?: boolean
  keyboardType?: 'default' | 'phone-pad' | 'decimal-pad' | 'numbers-and-punctuation'
}) {
  return (
    <View style={[s.fieldWrap, !last && s.fieldBorder]}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={s.fieldInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.gray[400]}
        textAlign="right"
        keyboardType={keyboardType}
      />
    </View>
  )
}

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

function MonthPicker({
  value, onChange,
}: {
  value: number | null
  onChange: (v: number | null) => void
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
      <View style={mp.row}>
        {MONTHS.map(m => {
          const active = value === m.n
          return (
            <Pressable
              key={m.n}
              style={[mp.chip, active && mp.chipActive]}
              onPress={() => onChange(active ? null : m.n)}
            >
              <Text style={[mp.text, active && mp.textActive]}>{m.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </ScrollView>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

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
  body:            { padding: 16, gap: 10 },
  sectionLabel:    { fontSize: fontSizes.xs, fontWeight: '700', color: colors.gray[500], textAlign: 'right', marginTop: 6 },

  // Card
  card:            {
    backgroundColor: colors.white,
    borderRadius: 16, paddingHorizontal: 16,
    borderWidth: 1, borderColor: colors.gray[100],
  },

  // Field rows
  fieldWrap:       { paddingVertical: 14 },
  fieldBorder:     { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  fieldInput:      { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 2 },

  // Switch row
  switchRow:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel:     { fontSize: fontSizes.base, color: colors.gray[800], fontWeight: '600' },

  // GPS
  gpsRow:          { paddingTop: 14, paddingBottom: 10 },
  gpsBtn:          {
    backgroundColor: colors.amber[500], borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 16,
    alignItems: 'center',
  },
  gpsBtnDisabled:  { opacity: 0.6 },
  gpsBtnText:      { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
  coordsBox:       {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
    gap: 8, paddingBottom: 14,
  },
  coordsIcon:      { fontSize: 16 },
  coordsText:      { fontSize: fontSizes.xs, color: colors.gray[600], fontFamily: 'monospace' },
  coordsClear:     { fontSize: fontSizes.sm, color: colors.gray[400], paddingHorizontal: 4 },
  gpsHint:         {
    fontSize: fontSizes.xs, color: colors.gray[400],
    textAlign: 'right', paddingBottom: 14, lineHeight: 18,
  },

  // Error / save
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 6 },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})

const cr = StyleSheet.create({
  row:        { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' },
  chip:       { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent' },
  chipActive: { backgroundColor: colors.amber[100], borderColor: colors.amber[500] },
  text:       { fontSize: fontSizes.sm, color: colors.gray[500] },
  textActive: { color: colors.amber[600], fontWeight: '700' },
})

const mp = StyleSheet.create({
  row:        { flexDirection: 'row', gap: 6, paddingBottom: 2 },
  chip:       { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent' },
  chipActive: { backgroundColor: colors.amber[100], borderColor: colors.amber[500] },
  text:       { fontSize: fontSizes.xs, color: colors.gray[500] },
  textActive: { color: colors.amber[600], fontWeight: '700' },
})
