import { useCallback, useState } from 'react'
import {
  View, Text, ScrollView, Pressable, StyleSheet, ActivityIndicator, Alert,
} from 'react-native'
import { useRouter, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { ui } from '../../lib/theme'
import { formatDateAr } from '../../lib/dates'
import { AppHeader, RoundButton, BigButton, Card, SectionTitle } from '../../components/ui'

// ─── Types ────────────────────────────────────────────────────────────────────

interface ApiaryRow {
  apiary_id:    string
  name:         string
  region:       string | null
  target_flora: string | null
  season_start: string | null
  season_end:   string | null
  hive_count:   number
}

// An apiary is a seasonal stay: no end date = the current one.
const isActive = (a: ApiaryRow) => !a.season_end
const period = (a: ApiaryRow) => (a.season_start ? formatDateAr(a.season_start, 'monthYear') : 'بدون تاريخ')
const sortKey = (a: ApiaryRow) => a.season_start ?? ''

// ─── Component ────────────────────────────────────────────────────────────────

export default function ApiariesList() {
  const router = useRouter()
  const { profile, signOut } = useAuth()
  const [apiaries,   setApiaries]   = useState<ApiaryRow[]>([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useFocusEffect(useCallback(() => { fetchApiaries() }, []))

  async function fetchApiaries() {
    setLoading(true)
    const { data, error } = await supabase
      .from('apiaries')
      .select('apiary_id, name, region, target_flora, season_start, season_end, hives(count)')

    if (error) { setError(error.message); setLoading(false); return }
    setError(null)

    const rows: ApiaryRow[] = (data ?? []).map((a: any) => ({
      apiary_id:    a.apiary_id,
      name:         a.name,
      region:       a.region,
      target_flora: a.target_flora,
      season_start: a.season_start,
      season_end:   a.season_end,
      hive_count:   a.hives?.[0]?.count ?? 0,
    }))
    // Newest stay first
    rows.sort((x, y) => sortKey(y).localeCompare(sortKey(x)))
    setApiaries(rows)
    setLoading(false)
  }

  // Long press on a card: edit or delete (keeps the old screen's functions
  // without small icons on every card)
  function openMenu(item: ApiaryRow) {
    Alert.alert(item.name, period(item), [
      { text: 'تعديل المنحل', onPress: () => router.push(`/(app)/apiary/${item.apiary_id}/edit`) },
      { text: 'حذف المنحل', style: 'destructive', onPress: () => confirmDelete(item) },
      { text: 'إلغاء', style: 'cancel' },
    ])
  }

  function confirmDelete(item: ApiaryRow) {
    Alert.alert(
      'حذف المنحل',
      `هل تريد حذف "${item.name}" وجميع خلاياه؟ لا يمكن التراجع عن هذا الإجراء.`,
      [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'حذف', style: 'destructive', onPress: () => deleteApiary(item.apiary_id) },
      ],
    )
  }

  async function deleteApiary(apiaryId: string) {
    setDeletingId(apiaryId)
    await supabase.from('inspections').delete().in(
      'hive_id',
      (await supabase.from('hives').select('hive_id').eq('apiary_id', apiaryId)).data?.map((h: any) => h.hive_id) ?? [],
    )
    await supabase.from('hives').delete().eq('apiary_id', apiaryId)
    const { error: err } = await supabase.from('apiaries').delete().eq('apiary_id', apiaryId)
    if (err) {
      setDeletingId(null)
      Alert.alert('خطأ', err.message)
      return
    }
    setApiaries(prev => prev.filter(a => a.apiary_id !== apiaryId))
    setDeletingId(null)
  }

  function openAccount() {
    Alert.alert(profile?.name ?? 'الحساب', undefined, [
      { text: 'تسجيل الخروج', style: 'destructive', onPress: signOut },
      { text: 'إلغاء', style: 'cancel' },
    ])
  }

  const current = apiaries.filter(isActive)
  const past    = apiaries.filter(a => !isActive(a))

  const renderCard = (item: ApiaryRow) => {
    const active = isActive(item)
    const busy = deletingId === item.apiary_id
    return (
      <Pressable
        key={item.apiary_id}
        onPress={() => !busy && router.push(`/(app)/apiary/${item.apiary_id}`)}
        onLongPress={() => openMenu(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.name} ${period(item)}`}
        style={({ pressed }) => [s.apCard, active && s.apCardNow, (pressed || busy) && { opacity: 0.7 }]}
      >
        <View style={[s.apIcon, !active && { backgroundColor: '#E7E5E4' }]}>
          <Ionicons name="file-tray-stacked" size={30} color={ui.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={s.nameRow}>
            <Text style={s.apName} numberOfLines={1}>{item.name}</Text>
            {active && <Text style={s.tag}>نشط</Text>}
          </View>
          <Text style={s.apPeriod}>{period(item)}</Text>
          <Text style={s.apMeta} numberOfLines={1}>
            {item.hive_count} خلية{item.region ? ` · ${item.region}` : ''}
          </Text>
        </View>
        {busy
          ? <ActivityIndicator color={ui.bad} />
          : <View style={[s.go, active && { backgroundColor: ui.ink }]}>
              <Ionicons name="chevron-back" size={26} color={active ? '#fff' : ui.ink} />
            </View>}
      </Pressable>
    )
  }

  return (
    <View style={s.root}>
      <AppHeader
        title="المناحل"
        compact
        right={
          <>
            <RoundButton icon="stats-chart" label="الإحصاء وتكلفة الكيلو" onPress={() => router.push('/(app)/cost-per-kg')} />
            <RoundButton icon="person-circle-outline" label="الحساب" onPress={openAccount} />
          </>
        }
      />

      <ScrollView contentContainerStyle={s.body}>
        {loading && <ActivityIndicator color={ui.amber} size="large" style={{ marginTop: 40 }} />}

        {error && (
          <Card style={{ borderColor: ui.bad }}>
            <Text style={s.errorText}>تعذّر تحميل المناحل: {error}</Text>
            <BigButton label="إعادة المحاولة" icon="refresh" variant="outline" onPress={fetchApiaries} style={{ marginTop: 12 }} />
          </Card>
        )}

        {!loading && !error && apiaries.length === 0 && (
          <Card style={{ alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 48 }}>🐝</Text>
            <Text style={s.emptyTitle}>لا توجد مناحل بعد</Text>
            <Text style={s.emptyHint}>ابدأ بإضافة منحلك الأول</Text>
          </Card>
        )}

        {current.length > 0 && <SectionTitle>المنحل الحالي</SectionTitle>}
        {current.map(renderCard)}

        {past.length > 0 && <SectionTitle>مواسم سابقة</SectionTitle>}
        {past.map(renderCard)}

        {!loading && apiaries.length > 0 && (
          <Text style={s.hint}>اضغط مطولاً على منحل لتعديله أو حذفه</Text>
        )}

        {!loading && (
          <BigButton label="منحل جديد" icon="add" variant="outline" onPress={() => router.push('/(app)/apiary/add')} />
        )}
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root:       { flex: 1, backgroundColor: ui.paper },
  body:       { padding: 16, gap: 14, paddingBottom: 40 },
  apCard:     { backgroundColor: ui.card, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1.5, borderColor: ui.line, elevation: 2, shadowColor: '#7c4a0a', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  apCardNow:  { borderWidth: 3, borderColor: ui.ink },
  apIcon:     { width: 64, height: 64, borderRadius: 20, backgroundColor: ui.amber, alignItems: 'center', justifyContent: 'center' },
  nameRow:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  apName:     { fontSize: 21, fontWeight: '900', color: ui.ink, flexShrink: 1 },
  tag:        { backgroundColor: ui.good, color: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2, fontSize: 15, fontWeight: '700', overflow: 'hidden' },
  apPeriod:   { fontSize: 17, fontWeight: '700', color: ui.amberDeep },
  apMeta:     { fontSize: 16, color: ui.ink2 },
  go:         { width: 52, height: 52, borderRadius: 26, backgroundColor: ui.tint, alignItems: 'center', justifyContent: 'center' },
  hint:       { fontSize: 15, color: ui.ink2, textAlign: 'center' },
  errorText:  { fontSize: 17, fontWeight: '700', color: ui.bad },
  emptyTitle: { fontSize: 21, fontWeight: '900', color: ui.ink },
  emptyHint:  { fontSize: 17, color: ui.ink2 },
})
