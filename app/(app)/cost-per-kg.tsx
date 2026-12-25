import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isCurrent, loadPlaces, period, type Place } from '../../lib/places'
import { type Input, type Result, results } from '../../lib/results'
import { supabase } from '../../lib/supabase'
import { kit } from '../../lib/theme'
import { Card, Chip, Fact, k, T, Tip } from '../../components/kit'
import { LoadProblem, ScreenHead } from '../../components/RecordList'

const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} ل.س`
const PARTS: [keyof Result, string][] = [['expenses', 'مصاريف الخلايا'], ['treatments', 'علاجات'], ['visits', 'زيارات'], ['rent', 'أجار الأرض'], ['moves', 'نقل الخلايا']]

/** النتائج: what the honey cost and what is left. */
export default function Results() {
  const bottom = useSafeAreaInsets().bottom
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [input,  setInput]  = useState<Input | null>(null)
  const [error,  setError]  = useState<string | null>(null)
  const [show,   setShow]   = useState<string>('now')
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const all = async (table: string, columns: string) => {
        const { data, error: e } = await supabase.from(table).select(columns)
        if (e) throw new Error(e.message)
        return data as any[]
      }
      const [p, visits, treatments, expenses, rent, moves, harvests] = await Promise.all([
        loadPlaces(), all('visit_logs', 'apiary_id, transport_cost, supply_cost'), all('health_treatments', 'apiary_id, cost'), all('hive_expenses', 'apiary_id, amount'),
        all('host_payments', 'apiary_id, amount'), all('transit_logs', 'from_apiary_id, to_apiary_id, moved_at, driver_cost, fuel_cost'), all('harvests', 'apiary_id, kg_total, price_per_kg'),
      ])
      setPlaces(p); setInput({ visits, treatments, expenses, rent, moves, harvests }); setError(null)
    } catch (e: any) { setError(e.message) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const year = (p: Place) => p.season_start?.slice(0, 4)
  const years = [...new Set((places ?? []).map(year).filter((y): y is string => !!y))].sort().reverse()
  const shown = (places ?? []).filter(p => show === 'all' || (show === 'now' ? isCurrent(p) : year(p) === show))
  const total = input && results(input, shown.map(p => p.apiary_id))

  const details = (r: Result) => (
    <View style={{ gap: 6 }}>
      {PARTS.filter(([key]) => r[key]).map(([key, label]) => (
        <View key={key} style={k.between}><T color={kit.ink2}>{label}</T><T w="bold">{money(r[key] as number)}</T></View>
      ))}
      {r.cost === 0 && <T color={kit.ink2}>لا تكاليف مسجلة.</T>}
    </View>
  )

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title="النتائج" sub="التكاليف والعسل والربح" />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 30 + bottom }]}>
        {error && <LoadProblem message={error} onRetry={load} />}
        {!input && !error && <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 40 }} />}
        {input && total && !error && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="الآن" on={show === 'now'} onPress={() => setShow('now')} />
              {years.map(y => <Chip key={y} label={y} on={show === y} onPress={() => setShow(y)} />)}
              <Chip label="الكل" on={show === 'all'} onPress={() => setShow('all')} />
            </View>
            <Card style={{ gap: 4 }}>
              <T color={kit.ink2}>{total.net >= 0 ? 'الربح' : 'الخسارة حتى الآن'}</T>
              <T w="bold" size={32} color={total.net >= 0 ? kit.ok : kit.bad} lines={1} style={{ lineHeight: 46 }}>{money(Math.abs(total.net))}</T>
            </Card>
            <View style={k.row}><Fact label="ثمن العسل" value={money(total.revenue)} /><Fact label="التكاليف" value={money(total.cost)} /></View>
            <View style={k.row}><Fact label="العسل" value={`${total.kg.toLocaleString('en-US')} كغ`} /><Fact label="تكلفة الكيلو" value={total.costPerKg == null ? 'لا حصاد بعد' : money(total.costPerKg)} /></View>
            {total.unpriced > 0 && <Tip>{total.unpriced.toLocaleString('en-US')} كغ بلا سعر، لذلك الربح الحقيقي أعلى.</Tip>}
            <T w="bold" size={20}>أين ذهب المال؟</T>
            <Card>{details(total)}</Card>
            {shown.length > 1 && <T w="bold" size={20}>كل مكان وحده</T>}
            {shown.length > 1 && shown.map(p => {
              const r = results(input, [p.apiary_id]), open = openId === p.apiary_id
              return (
                <Card key={p.apiary_id} onPress={() => setOpenId(open ? null : p.apiary_id)} style={{ gap: 12 }} label={`${p.name}، ${money(r.net)}`}>
                  <View style={k.row}>
                    <View style={{ flex: 1 }}><T w="bold" lines={1}>{p.name}</T><T size={16} color={kit.ink2}>{period(p)} · {r.kg.toLocaleString('en-US')} كغ</T></View>
                    <T w="bold" color={r.net >= 0 ? kit.ok : kit.bad}>{r.net < 0 ? '−' : ''}{money(Math.abs(r.net))}</T>
                    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={kit.ink2} />
                  </View>
                  {open && details(r)}
                </Card>
              )
            })}
            {shown.length === 0 && <Tip>لا أماكن في هذه الفترة.</Tip>}
          </>
        )}
      </ScrollView>
    </View>
  )
}
