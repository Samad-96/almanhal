import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatDateAr } from '../lib/dates'
import { type Kind, spec } from '../lib/records'
import { supabase } from '../lib/supabase'
import { kit } from '../lib/theme'
import { Button, Card, Hero, IconButton, k, T, Tip } from './kit'

type Row = Record<string, any>

export function RecordCard({ kind, row, sub, onPress }: { kind: Kind; row: Row; sub?: string; onPress: () => void }) {
  const s = spec(kind)
  const bad = kind === 'inspection' && (row.overall_health ?? 9) <= 2
  return (
    <Card onPress={onPress} style={[k.row, { minHeight: 80 }]}>
      <View style={[k.icon, { width: 50, height: 50, borderRadius: 16 }, bad && { backgroundColor: kit.badBg }]}><Ionicons name={s.icon} size={24} color={bad ? kit.bad : kit.ink} /></View>
      <View style={{ flex: 1 }}>
        <T w="bold" lines={2}>{s.line(row) || s.title}</T>
        <T size={16} color={kit.ink2} lines={1}>{formatDateAr(row[s.date])}{sub ? ` · ${sub}` : ''}</T>
      </View>
      <Ionicons name="chevron-back" size={22} color={kit.ink2} />
    </Card>
  )
}

export function ScreenHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  const router = useRouter()
  return (
    <Hero>
      <View style={k.row}>
        <IconButton icon="arrow-forward" label="رجوع" dark onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <T w="bold" size={26} color="#fff" lines={1}>{title}</T>
          {sub ? <T size={17} color={kit.onDark} lines={1}>{sub}</T> : null}
        </View>
        {right}
      </View>
    </Hero>
  )
}

export function LoadProblem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card style={{ gap: 12 }}>
      <T w="bold" size={20}>لا أستطيع التحميل الآن</T>
      <T size={16} color={kit.ink2}>{message}</T>
      <Button label="إعادة المحاولة" icon="refresh" small onPress={onRetry} />
    </Card>
  )
}

/** Visits, harvests or rent of one place. */
export function RecordList({ kind, add, edit }: { kind: Kind; add: string; edit: string }) {
  const s = spec(kind)
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const { id } = useLocalSearchParams<{ id: string }>()
  const [place, setPlace] = useState<Row | null>(null)
  const [rows,  setRows]  = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [p, r] = await Promise.all([
      supabase.from('apiaries').select('name, host_name, host_fee_amount').eq('apiary_id', id).single(),
      supabase.from(s.table).select('*').eq('apiary_id', id).order(s.date, { ascending: false }),
    ])
    const err = p.error ?? r.error
    if (err) { setError(err.message); return }
    setPlace(p.data); setRows(r.data); setError(null)
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const go = (path: string) => router.push(`/(app)/apiary/${id}/${path}` as any)
  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title={s.list} sub={place?.name} />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 30 + bottom }]}>
        {error && <LoadProblem message={error} onRetry={load} />}
        {!rows && !error && <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 40 }} />}
        {rows && !error && (
          <>
            {rows.length > 0 && <Card style={k.between}><T w="bold">المجموع</T><T w="bold" size={23}>{s.total!(rows)}</T></Card>}
            {kind === 'rent' && !!place?.host_fee_amount && <Tip>المتفق عليه{place.host_name ? ` مع ${place.host_name}` : ''}: {Number(place.host_fee_amount).toLocaleString('en-US')} ل.س</Tip>}
            <Button label="إضافة" icon="add" onPress={() => go(add)} />
            {kind === 'harvest' && rows.length > 0 && <Button label="تقدير آخر حصاد لكل خلية" icon="stats-chart-outline" look="soft" small onPress={() => go(`harvest-estimate?harvestId=${rows[0].harvest_id}`)} />}
            {rows.length === 0 && <Tip>لا سجلات بعد.</Tip>}
            {rows.map(r => (
              <View key={r[s.pk]} style={{ gap: 8 }}>
                <RecordCard kind={kind} row={r} onPress={() => go(`${edit}?${s.param}=${r[s.pk]}`)} />
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  )
}
