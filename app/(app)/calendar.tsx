import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { hives as countHives } from '../../lib/arabic'
import { todayISO } from '../../lib/attention'
import { formatDateAr } from '../../lib/dates'
import { monthGrid } from '../../lib/month'
import { type Kind, spec } from '../../lib/records'
import { supabase } from '../../lib/supabase'
import { loadTasks, type Task } from '../../lib/tasks'
import { kit } from '../../lib/theme'
import { Button, Card, IconButton, k, T, Tip } from '../../components/kit'
import { LoadProblem, ScreenHead } from '../../components/RecordList'
import { TaskCard } from '../../components/TaskCard'

// The week starts on Saturday, as on calendars in Syria
const DAYS = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج']
const KINDS: Kind[] = ['inspection', 'treatment', 'harvest', 'visit']
interface Event { date: string; kind: Kind; place: string }

/** التقويم: what is planned and what was done. */
export default function Calendar() {
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const today = todayISO()
  const [month,  setMonth]  = useState(today.slice(0, 7))
  const [day,    setDay]    = useState(today)
  const [tasks,  setTasks]  = useState<Task[] | null>(null)
  const [events, setEvents] = useState<Event[] | null>(null)
  const [error,  setError]  = useState<string | null>(null)
  const weeks = monthGrid(month)

  const load = useCallback(async () => {
    const all = monthGrid(month).flat().filter((d): d is string => !!d)
    const from = all[0], to = all[all.length - 1]
    try {
      const [t, ...rows] = await Promise.all([loadTasks({ from, to }), ...KINDS.map(async kind => {
        const s = spec(kind)
        const { data, error: e } = await supabase.from(s.table).select(`${s.date}, apiaries(name)`).gte(s.date, from).lte(s.date, to)
        if (e) throw new Error(e.message)
        return (data as any[]).map(r => ({ date: String(r[s.date]).slice(0, 10), kind, place: r.apiaries?.name ?? '' }))
      })])
      setTasks(t); setEvents(rows.flat()); setError(null)
    } catch (e: any) { setError(e.message) }
  }, [month])
  useFocusEffect(useCallback(() => { load() }, [load]))

  function move(n: number) {
    const [y, m] = month.split('-').map(Number), d = todayISO(new Date(y, m - 1 + n, 1)).slice(0, 7)
    setMonth(d); setDay(d === today.slice(0, 7) ? today : `${d}-01`); setEvents(null)
  }
  const dayTasks = (tasks ?? []).filter(t => t.due_date === day)
  const groups = new Map<string, { kind: Kind; place: string; n: number }>()
  for (const e of (events ?? []).filter(x => x.date === day)) {
    const key = `${e.kind}|${e.place}`
    groups.set(key, { ...e, n: (groups.get(key)?.n ?? 0) + 1 })
  }
  const [y, m, d] = day.split('-').map(Number)

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title="التقويم" />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 30 + bottom }]}>
        {error && <LoadProblem message={error} onRetry={load} />}
        <Card style={{ gap: 8, padding: 12 }}>
          <View style={k.between}>
            <IconButton icon="chevron-forward" label="الشهر السابق" onPress={() => move(-1)} />
            <T w="bold" size={21} lines={1}>{formatDateAr(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1), 'monthYear')}</T>
            <IconButton icon="chevron-back" label="الشهر التالي" onPress={() => move(1)} />
          </View>
          <View style={{ flexDirection: 'row' }}>{DAYS.map(x => <T key={x} size={15} color={kit.ink2} style={{ flex: 1, textAlign: 'center' }}>{x}</T>)}</View>
          {weeks.map((w, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>
              {w.map((x, n) => (
                <Pressable key={n} disabled={!x} onPress={() => x && setDay(x)} accessibilityRole="button" accessibilityState={{ selected: x === day }} accessibilityLabel={x ? formatDateAr(new Date(x), 'dayMonth') : undefined}
                  style={[s.day, x === day && { backgroundColor: kit.ink }, x === today && x !== day && { borderWidth: 2, borderColor: kit.honey }]}>
                  {x && <T w="bold" size={18} color={x === day ? '#fff' : kit.ink} style={{ lineHeight: 25 }}>{Number(x.slice(8))}</T>}
                  <View style={{ flexDirection: 'row', gap: 4, height: 8 }}>
                    {x && tasks?.some(t => t.due_date === x && !t.done_at) && <View style={[s.dot, { backgroundColor: kit.honey }]} />}
                    {x && events?.some(e => e.date === x) && <View style={[s.dot, { backgroundColor: kit.green }]} />}
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
          <View style={[k.row, { gap: 16, paddingHorizontal: 6 }]}>
            {tasks && <View style={[k.row, { gap: 6 }]}><View style={[s.dot, { backgroundColor: kit.honey }]} /><T size={15} color={kit.ink2}>مهمة</T></View>}
            <View style={[k.row, { gap: 6 }]}><View style={[s.dot, { backgroundColor: kit.green }]} /><T size={15} color={kit.ink2}>عمل مسجّل</T></View>
          </View>
        </Card>
        <T w="bold" size={20}>{day === today ? 'اليوم' : formatDateAr(new Date(y, m - 1, d))}</T>
        {!events && !error && <ActivityIndicator color={kit.honey} size="large" />}
        {dayTasks.map(t => <TaskCard key={t.task_id} task={t} onChange={load} />)}
        {[...groups.values()].map(g => (
          <Card key={g.kind + g.place} style={[k.row, { minHeight: 76 }]}>
            <View style={k.icon}><Ionicons name={spec(g.kind).icon} size={26} color={kit.ink} /></View>
            <View style={{ flex: 1 }}><T w="bold">{spec(g.kind).title}{spec(g.kind).owner === 'hive' ? ` · ${countHives(g.n)}` : ''}</T><T size={16} color={kit.ink2} lines={1}>{g.place}</T></View>
          </Card>
        ))}
        {events && !dayTasks.length && !groups.size && <Tip>لا شيء في هذا اليوم.</Tip>}
        {tasks && <Button label="مهمة جديدة" icon="add" look="soft" small onPress={() => router.push(`/(app)/task?date=${day}` as any)} />}
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  day: { flex: 1, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
