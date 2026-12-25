import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { days } from '../../../../lib/arabic'
import { daysAgo, type Hive, newest, reasons } from '../../../../lib/attention'
import { formatDateAr } from '../../../../lib/dates'
import { type Kind, RECORDS, spec } from '../../../../lib/records'
import { HivePhoto } from '../../../../components/HivePhoto'
import { supabase } from '../../../../lib/supabase'
import { hiveOriginCls, hiveStatusCls, kit } from '../../../../lib/theme'
import { Button, Chip, Fact, IconButton, k, T, Tip } from '../../../../components/kit'
import { LoadProblem, RecordCard, ScreenHead } from '../../../../components/RecordList'

type Row = Record<string, any>
type Entry = { kind: 'inspection' | 'treatment' | 'expense'; row: Row }
const KINDS = ['inspection', 'treatment', 'expense'] as const

/** Everything about one hive, newest first. Entries from earlier places name the place. */
export default function HiveRecord() {
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const { id } = useLocalSearchParams<{ id: string }>()
  const [hive,    setHive]    = useState<Row | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [show,    setShow]    = useState<Kind | 'all'>('all')
  const [error,   setError]   = useState<string | null>(null)

  const load = useCallback(async () => {
    const [h, ...lists] = await Promise.all([
      supabase.from('hives').select('*, apiaries!apiary_id(name)').eq('hive_id', id).single(),
      ...KINDS.map(kind => supabase.from(spec(kind).table).select('*, apiaries(name, season_start)').eq('hive_id', id)),
    ])
    const err = h.error ?? lists.find(l => l.error)?.error
    if (err) { setError(err.message); return }
    const all = KINDS.flatMap((kind, i) => (lists[i].data as Row[]).map(row => ({ kind, row })))
    all.sort((a, b) => String(b.row[RECORDS[b.kind].date]).localeCompare(String(a.row[RECORDS[a.kind].date])))
    setHive(h.data); setEntries(all); setError(null)
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const go = (path: string) => router.push(`/(app)/hive/${id}/${path}` as any)
  const last = newest(entries.filter(e => e.kind === 'inspection').map(e => e.row as any))
  const why = hive ? reasons({ ...hive, last } as Hive) : []
  const shown = entries.filter(e => show === 'all' || e.kind === show)
  const spent = entries.filter(e => e.kind === 'expense').map(e => e.row)

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title={hive ? `خلية ${hive.label}` : '…'} sub={hive ? [hive.apiaries?.name, hiveStatusCls[hive.status]?.label].filter(Boolean).join(' · ') : undefined}
        right={hive && <IconButton icon="create-outline" label="تعديل الخلية" dark onPress={() => go('edit')} />} />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 30 + bottom }]}>
        {error && <LoadProblem message={error} onRetry={load} />}
        {!hive && !error && <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 40 }} />}
        {hive && !error && (
          <>
            {why.length > 0 && <Tip look="bad">{why.join(' · ')}</Tip>}
            <View style={k.row}>
              <Fact label="آخر فحص" value={last ? (n => (n <= 0 ? 'اليوم' : `قبل ${days(n)}`))(daysAgo(last.check_date)) : 'لا يوجد'} />
              <Fact label="الملكة منذ" value={hive.queen_installed ? formatDateAr(hive.queen_installed, 'monthYear') : 'غير معروف'} />
            </View>
            {hive.origin && hive.origin !== 'unknown' && <T size={16} color={kit.ink2}>الأصل: {hiveOriginCls[hive.origin]?.label}</T>}
            {hive.status === 'active' && <Button label="فحص بالصوت" icon="mic" onPress={() => router.push(`/(app)/apiary/${hive.apiary_id}/voice-inspection?hiveId=${id}&label=${encodeURIComponent(hive.label)}` as any)} />}
            <Button label="فحص يدوي" icon="clipboard-outline" look="soft" small onPress={() => go('add-inspection')} />
            <View style={k.row}>
              <Button label="علاج" icon="medkit-outline" look="soft" small style={{ flex: 1 }} onPress={() => go('add-treatment')} />
              <Button label="مصروف" icon="cash-outline" look="soft" small style={{ flex: 1 }} onPress={() => go('add-expense')} />
            </View>
            <HivePhoto hiveId={id} add />
            <T w="bold" size={20}>السجل</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="الكل" on={show === 'all'} onPress={() => setShow('all')} />
              {KINDS.map(kind => <Chip key={kind} label={RECORDS[kind].list} on={show === kind} onPress={() => setShow(kind)} />)}
            </View>
            {show === 'expense' && spent.length > 0 && <Tip>المجموع: {RECORDS.expense.total(spent)}</Tip>}
            {shown.length === 0 && <Tip>لا سجلات بعد.</Tip>}
            {shown.map(({ kind, row }) => (
              <RecordCard key={row[spec(kind).pk]} kind={kind} row={row}
                sub={row.apiary_id && row.apiary_id !== hive.apiary_id ? row.apiaries?.name : undefined}
                onPress={() => go(`edit-${kind}?${spec(kind).param}=${row[spec(kind).pk]}`)} />
            ))}
          </>
        )}
      </ScrollView>
    </View>
  )
}
