import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, Pressable, TextInput,
  StyleSheet, ActivityIndicator, Alert,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { useAuth } from '../../../../contexts/AuthContext'
import { colors, fontSizes } from '../../../../lib/theme'

// ─── Types ────────────────────────────────────────────────────────────────────

interface HiveOption {
  hive_id: string
  label:   string
}

interface ApiaryOption {
  apiary_id: string
  name:      string
  region:    string | null
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function MoveHives() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()  // current apiary
  const { session } = useAuth()

  const [hives,         setHives]         = useState<HiveOption[]>([])
  const [apiaries,      setApiaries]      = useState<ApiaryOption[]>([])
  const [selectedHives, setSelectedHives] = useState<Set<string>>(new Set())
  const [destApiary,    setDestApiary]    = useState<string | null>(null)
  const [currentName,   setCurrentName]   = useState('')
  const [loading,       setLoading]       = useState(true)
  const [saving,        setSaving]        = useState(false)

  // ── Transport details (optional)
  const [driverName,    setDriverName]    = useState('')
  const [vehicleInfo,   setVehicleInfo]   = useState('')
  const [driverCost,    setDriverCost]    = useState('')
  const [fuelCost,      setFuelCost]      = useState('')
  const [distanceKm,    setDistanceKm]    = useState('')
  const [departureTime, setDepartureTime] = useState('')
  const [arrivalTime,   setArrivalTime]   = useState('')
  const [transitNotes,  setTransitNotes]  = useState('')

  useFocusEffect(useCallback(() => { fetchData() }, [id]))

  async function fetchData() {
    setLoading(true)

    const [hivesRes, apiariesRes] = await Promise.all([
      supabase
        .from('hives')
        .select('hive_id, label')
        .eq('apiary_id', id)
        .eq('status', 'active')
        .order('label'),
      supabase
        .from('apiaries')
        .select('apiary_id, name, region')
        .neq('apiary_id', id)       // exclude current apiary
        .order('name'),
    ])

    // get current apiary name for display
    const { data: cur } = await supabase
      .from('apiaries')
      .select('name')
      .eq('apiary_id', id)
      .single()

    setCurrentName(cur?.name ?? '')
    setHives(hivesRes.data ?? [])
    setApiaries(apiariesRes.data ?? [])

    // auto-select all hives (dad always moves everything)
    const allIds = new Set((hivesRes.data ?? []).map((h: any) => h.hive_id as string))
    setSelectedHives(allIds)

    setLoading(false)
  }

  function toggleHive(hiveId: string) {
    setSelectedHives(prev => {
      const next = new Set(prev)
      next.has(hiveId) ? next.delete(hiveId) : next.add(hiveId)
      return next
    })
  }

  function selectAll() {
    setSelectedHives(new Set(hives.map(h => h.hive_id)))
  }

  function clearAll() {
    setSelectedHives(new Set())
  }

  const allSelected = selectedHives.size === hives.length && hives.length > 0

  async function move() {
    if (selectedHives.size === 0) { Alert.alert('تنبيه', 'اختر خلية واحدة على الأقل'); return }
    if (!destApiary)              { Alert.alert('تنبيه', 'اختر المنحل الوجهة');         return }

    setSaving(true)
    const hiveIds = Array.from(selectedHives)

    // 1. Update apiary_id on each selected hive
    const { error: updateErr } = await supabase
      .from('hives')
      .update({ apiary_id: destApiary })
      .in('hive_id', hiveIds)

    if (updateErr) {
      setSaving(false)
      Alert.alert('خطأ', updateErr.message)
      return
    }

    // 2. Log one transit record per hive (including transport details)
    const logs = hiveIds.map(hiveId => ({
      user_id:        session!.user.id,
      hive_id:        hiveId,
      from_apiary_id: id,
      to_apiary_id:   destApiary,
      moved_at:       new Date().toISOString().split('T')[0],
      driver_name:    driverName.trim()    || null,
      vehicle_info:   vehicleInfo.trim()   || null,
      driver_cost:    driverCost           ? parseFloat(driverCost)  : null,
      fuel_cost:      fuelCost             ? parseFloat(fuelCost)    : null,
      distance_km:    distanceKm           ? parseFloat(distanceKm)  : null,
      departure_time: departureTime.trim() || null,
      arrival_time:   arrivalTime.trim()   || null,
      transit_notes:  transitNotes.trim()  || null,
    }))

    await supabase.from('transit_logs').insert(logs)

    setSaving(false)

    const destName = apiaries.find(a => a.apiary_id === destApiary)?.name ?? ''
    Alert.alert(
      'تم النقل ✅',
      `تم نقل ${hiveIds.length} خلية إلى "${destName}" بنجاح.`,
      [{ text: 'حسناً', onPress: () => router.back() }],
    )
  }

  if (loading) {
    return (
      <View style={s.root}>
        <Header name={currentName} onBack={() => router.back()} />
        <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>
      </View>
    )
  }

  return (
    <View style={s.root}>
      <Header name={currentName} onBack={() => router.back()} />

      <FlatList
        data={[]}           // we render everything as headers/sections manually
        ListHeaderComponent={(
          <View style={s.body}>

            {/* ── Section 1: Select hives ── */}
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>الخلايا المراد نقلها</Text>
              <Pressable onPress={allSelected ? clearAll : selectAll}>
                <Text style={s.selectAllBtn}>
                  {allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                </Text>
              </Pressable>
            </View>

            {hives.length === 0 ? (
              <View style={s.emptyBox}>
                <Text style={s.emptyText}>لا توجد خلايا نشطة في هذا المنحل</Text>
              </View>
            ) : (
              <View style={s.card}>
                {hives.map((hive, i) => {
                  const checked = selectedHives.has(hive.hive_id)
                  return (
                    <Pressable
                      key={hive.hive_id}
                      style={[s.hiveRow, i < hives.length - 1 && s.hiveRowBorder]}
                      onPress={() => toggleHive(hive.hive_id)}
                    >
                      <View style={[s.checkbox, checked && s.checkboxChecked]}>
                        {checked && <Text style={s.checkmark}>✓</Text>}
                      </View>
                      <View style={[s.hiveDot, { backgroundColor: colors.amber[100] }]}>
                        <Text style={s.hiveDotText}>{hive.label}</Text>
                      </View>
                      <Text style={s.hiveLabel}>خلية {hive.label}</Text>
                    </Pressable>
                  )
                })}
              </View>
            )}

            {/* ── Section 2: Select destination ── */}
            <Text style={[s.sectionTitle, { marginTop: 8 }]}>المنحل الوجهة</Text>

            {apiaries.length === 0 ? (
              <View style={s.emptyBox}>
                <Text style={s.emptyText}>لا توجد مناحل أخرى — أضف منحلاً جديداً أولاً</Text>
              </View>
            ) : (
              <View style={s.card}>
                {apiaries.map((ap, i) => {
                  const selected = destApiary === ap.apiary_id
                  return (
                    <Pressable
                      key={ap.apiary_id}
                      style={[s.apiaryRow, i < apiaries.length - 1 && s.hiveRowBorder, selected && s.apiaryRowSelected]}
                      onPress={() => setDestApiary(ap.apiary_id)}
                    >
                      <View style={[s.radio, selected && s.radioSelected]}>
                        {selected && <View style={s.radioDot} />}
                      </View>
                      <View style={s.apiaryInfo}>
                        <Text style={[s.apiaryName, selected && s.apiaryNameSelected]}>{ap.name}</Text>
                        {ap.region && <Text style={s.apiaryRegion}>{ap.region}</Text>}
                      </View>
                    </Pressable>
                  )
                })}
              </View>
            )}

            {/* ── Section 3: Transport details ── */}
            <Text style={[s.sectionTitle, { marginTop: 8 }]}>تفاصيل النقل (اختياري)</Text>
            <View style={s.card}>
              <TransportField label="اسم السائق"         value={driverName}    onChange={setDriverName}    border />
              <TransportField label="معلومات المركبة"    value={vehicleInfo}   onChange={setVehicleInfo}   border />
              <TransportField label="أجر السائق (ل.س)"   value={driverCost}    onChange={setDriverCost}    border keyboardType="decimal-pad" />
              <TransportField label="تكلفة الوقود (ل.س)" value={fuelCost}      onChange={setFuelCost}      border keyboardType="decimal-pad" />
              <TransportField label="المسافة (كم)"       value={distanceKm}    onChange={setDistanceKm}    border keyboardType="decimal-pad" />
              <TransportField label="وقت الانطلاق"       value={departureTime} onChange={setDepartureTime} border placeholder="مثال: 06:00" />
              <TransportField label="وقت الوصول"         value={arrivalTime}   onChange={setArrivalTime}   border placeholder="مثال: 10:30" />
              <TransportField label="ملاحظات النقل"      value={transitNotes}  onChange={setTransitNotes}  />
            </View>

            {/* ── Move button ── */}
            <Pressable
              style={[s.moveBtn, (saving || selectedHives.size === 0 || !destApiary) && s.moveBtnDisabled]}
              onPress={move}
              disabled={saving || selectedHives.size === 0 || !destApiary}
            >
              {saving
                ? <ActivityIndicator color={colors.white} />
                : <Text style={s.moveBtnText}>
                    نقل {selectedHives.size > 0 ? `${selectedHives.size} ` : ''}خلية 🚚
                  </Text>
              }
            </Pressable>

            <View style={{ height: 32 }} />
          </View>
        )}
        keyExtractor={() => 'header'}
        renderItem={null}
      />
    </View>
  )
}

// ─── TransportField sub-component ────────────────────────────────────────────

function TransportField({
  label, value, onChange, border = false, keyboardType = 'default', placeholder,
}: {
  label: string
  value: string
  onChange: (t: string) => void
  border?: boolean
  keyboardType?: 'default' | 'decimal-pad'
  placeholder?: string
}) {
  return (
    <View style={[tf.wrap, border && tf.border]}>
      <Text style={tf.label}>{label}</Text>
      <TextInput
        style={tf.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? '—'}
        placeholderTextColor={colors.gray[400]}
        textAlign="right"
        keyboardType={keyboardType}
      />
    </View>
  )
}

const tf = StyleSheet.create({
  wrap:   { paddingVertical: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  label:  { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 6 },
  input:  { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 2 },
})

// ─── Header sub-component ─────────────────────────────────────────────────────

function Header({ name, onBack }: { name: string; onBack: () => void }) {
  return (
    <View style={s.header}>
      <Pressable onPress={onBack} style={s.backBtn}>
        <Text style={s.backBtnText}>→</Text>
      </Pressable>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={s.headerTitle}>نقل الخلايا 🚚</Text>
        {name ? <Text style={s.headerSub}>من: {name}</Text> : null}
      </View>
      <View style={{ width: 36 }} />
    </View>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root:              { flex: 1, backgroundColor: colors.gray[50] },

  // Header
  header:            {
    backgroundColor: colors.gray[900],
    paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn:           { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText:       { color: colors.white, fontSize: fontSizes.lg },
  headerTitle:       { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  headerSub:         { fontSize: fontSizes.xs, color: colors.gray[400], marginTop: 2 },

  // Body
  body:              { padding: 16, gap: 12 },
  center:            { flex: 1, alignItems: 'center', justifyContent: 'center' },

  sectionHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle:      { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[700], textAlign: 'right' },
  selectAllBtn:      { fontSize: fontSizes.sm, color: colors.amber[600], fontWeight: '600' },

  card:              {
    backgroundColor: colors.white, borderRadius: 16,
    borderWidth: 1, borderColor: colors.gray[100], overflow: 'hidden',
  },

  // Hive rows
  hiveRow:           { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  hiveRowBorder:     { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  checkbox:          {
    width: 22, height: 22, borderRadius: 6,
    borderWidth: 2, borderColor: colors.gray[300],
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxChecked:   { backgroundColor: colors.amber[500], borderColor: colors.amber[500] },
  checkmark:         { color: colors.white, fontSize: 13, fontWeight: '700' },
  hiveDot:           { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  hiveDotText:       { fontSize: fontSizes.sm, fontWeight: '800', color: colors.amber[600] },
  hiveLabel:         { flex: 1, fontSize: fontSizes.base, color: colors.gray[800], textAlign: 'right' },

  // Apiary rows
  apiaryRow:         { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  apiaryRowSelected: { backgroundColor: colors.amber[100] + '66' },
  radio:             {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: colors.gray[300],
    alignItems: 'center', justifyContent: 'center',
  },
  radioSelected:     { borderColor: colors.amber[500] },
  radioDot:          { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.amber[500] },
  apiaryInfo:        { flex: 1, alignItems: 'flex-end' },
  apiaryName:        { fontSize: fontSizes.base, color: colors.gray[800], fontWeight: '600' },
  apiaryNameSelected:{ color: colors.amber[700] },
  apiaryRegion:      { fontSize: fontSizes.xs, color: colors.gray[400] },

  // Empty
  emptyBox:          { backgroundColor: colors.white, borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: colors.gray[100] },
  emptyText:         { fontSize: fontSizes.sm, color: colors.gray[400] },

  // Move button
  moveBtn:           { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 },
  moveBtnDisabled:   { opacity: 0.45 },
  moveBtnText:       { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
