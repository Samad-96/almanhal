import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../../contexts/AuthContext'
import { dueHives, type Hive, reasons, stateOf } from '../../lib/attention'
import { hives as countHives } from '../../lib/arabic'
import { formatDateAr } from '../../lib/dates'
import { isCurrent, loadHives, loadPlaces, pickPlace, type Place, rememberPlace } from '../../lib/places'
import { hiveLook, kit } from '../../lib/theme'
import { Button, Card, Hero, IconButton, k, T, Tip } from '../../components/kit'
import { BAR_SPACE, BottomBar } from '../../components/BottomBar'
import { TaskCard } from '../../components/TaskCard'
import { isThere } from '../../lib/assistant'
import { todayISO } from '../../lib/attention'
import { loadTasks, type Task } from '../../lib/tasks'
import { Waiting } from '../../components/Waiting'
import { PlaceSheet } from '../../components/PlaceSheet'

const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

/** اليوم: the one thing that matters now, then the overview. */
export default function Today() {
  const router = useRouter()
  const { profile, signOut } = useAuth()
  const [places,  setPlaces]  = useState<Place[] | null>(null)
  const [place,   setPlace]   = useState<Place | null>(null)
  const [hives,   setHives]   = useState<Hive[]>([])
  const [error,   setError]   = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [tasks,   setTasks]   = useState<Task[]>([])
  const [friend,  setFriend]  = useState(false)

  const load = useCallback(async () => {
    try {
      const all = await loadPlaces()
      const p = await pickPlace(all)
      setHives(p ? await loadHives(p.apiary_id) : [])
      setPlace(p); setPlaces(all); setError(null)
      isThere().then(setFriend).catch(() => {})
      setTasks(((await loadTasks()) ?? []).filter(t => t.due_date <= todayISO()))
    } catch (e: any) { setError(e.message) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  async function choose(p: Place) { await rememberPlace(p.apiary_id); load() }

  function account() {
    Alert.alert(profile?.name ?? 'الحساب', undefined, [
      { text: 'تسجيل الخروج', style: 'destructive', onPress: signOut },
      { text: 'إلغاء', style: 'cancel' },
    ])
  }

  const now = new Date()
  const past = place && !isCurrent(place)
  const due = past ? [] : dueHives(hives)
  const first = due[0]
  const active = hives.filter(h => h.status === 'active')
  const count = (...s: string[]) => active.filter(h => s.includes(stateOf(h))).length
  const problems = count('problem'), late = count('late'), fine = count('good', 'fair')
  const toApiary = (filter?: string) => place && router.push(`/(app)/apiary/${place.apiary_id}${filter ? `?show=${filter}` : ''}` as any)
  const voice = () => place && router.push(`/(app)/apiary/${place.apiary_id}/voice-inspection`)

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: BAR_SPACE + 30 }}>
        <Hero photo>
          <View style={k.between}>
            <Pressable onPress={() => router.push('/(app)/calendar' as any)} accessibilityRole="button" accessibilityHint="يفتح التقويم" style={({ pressed }) => [s.date, pressed && k.pressed]}><Ionicons name="calendar-outline" size={20} color={kit.honey} /><T w="semi" size={15} color="#fff" lines={1}>{`${WEEKDAYS[now.getDay()]} ${formatDateAr(now, 'dayMonth')}`.replace(/ /g, '\u00A0')}</T></Pressable>
            <IconButton icon="person-outline" label="الحساب" dark onPress={account} />
          </View>

          {!places && !error && <ActivityIndicator color={kit.honey} size="large" style={{ marginVertical: 60 }} />}

          {error && (
            <>
              <T w="bold" size={26} color="#fff">لا أستطيع تحميل بياناتك الآن</T>
              <T size={17} color={kit.onDark}>تحقّق من الإنترنت ثم حاول مرة أخرى. بياناتك لم تضِع.</T>
              <T size={15} color={kit.onDark} lines={2}>{error}</T>
              <Button label="إعادة المحاولة" icon="refresh" onPress={load} />
            </>
          )}

          {places && !error && !place && (
            <>
              <T w="bold" size={26} color="#fff">أهلاً بك. لنبدأ بأول مكان.</T>
              <T size={17} color={kit.onDark}>أين تضع خلاياك الآن؟</T>
              <Button label="إضافة المكان" icon="location" onPress={() => router.push('/(app)/apiary/add')} />
            </>
          )}

          {!error && place && (
            <>
              <View style={[k.row, { alignItems: 'flex-start', gap: 14 }]}>
                {first && <T w="bold" size={first.label.length > 2 ? 44 : 60} color={kit.honey} lines={1} style={{ lineHeight: first.label.length > 2 ? 58 : 74 }}>{first.label}</T>}
                <View style={{ flex: 1 }}>
                  <T w="bold" size={26} color="#fff" style={{ lineHeight: 37 }}>
                    {first ? `خلية ${first.label} تحتاجك اليوم.` : past ? 'هذا موسم سابق.' : active.length ? 'كل شيء على ما يرام اليوم.' : 'لا خلايا هنا بعد.'}
                  </T>
                  <T size={17} color={kit.onDark}>
                    {first ? `${reasons(first).join('، ')}.` : past ? 'اختر مكانك الحالي لترى ما يحتاجك.' : active.length ? 'لا توجد خلية تحتاج انتباهك.' : 'امشِ بين الخلايا وتكلّم، فأضيفها وحدي.'}
                  </T>
                </View>
              </View>
              {first && <Button label={`فحص خلية ${first.label}`} icon="mic" onPress={() => router.push(`/(app)/apiary/${place.apiary_id}/voice-inspection?hiveId=${first.hive_id}&label=${encodeURIComponent(first.label)}` as any)} />}
              {past
                ? <Button label="اختيار المكان" icon="location" onPress={() => setChoosing(true)} />
                : active.length
                  ? <Button label="سجّل كل الخلايا بالصوت" icon="mic" look={first ? 'glass' : 'honey'} small={!!first} onPress={voice} />
                  : <><Button label="ابدأ أول فحص بالصوت" icon="mic" onPress={voice} /><Button label="خلية جديدة" icon="add" look="glass" small onPress={() => router.push(`/(app)/apiary/${place.apiary_id}/add-hive`)} /></>}
            </>
          )}
        </Hero>

        {!error && place && (
          <View style={k.body}>
            <Waiting places={places ?? []} />
            {friend && <Button label="تحدث مع رفيق" icon="chatbubble-ellipses-outline" look="dark" small onPress={() => router.push('/(app)/assistant' as any)} />}
            {tasks.length > 0 && <T w="bold" size={20}>مهام اليوم</T>}
            {tasks.map(t => <TaskCard key={t.task_id} task={t} onChange={load} />)}
            {active.length > 0 && (
              <Card style={{ gap: 12 }}>
                <View style={k.between}><T w="bold" size={20} lines={1} style={{ flexShrink: 1 }}>{place.name}</T><T size={16} color={kit.ink2}>{countHives(active.length)}</T></View>
                <View style={s.pulse} importantForAccessibility="no-hide-descendants">
                  {([[fine, kit.green], [late, kit.honey], [problems, kit.red]] as const).filter(x => x[0]).map(([n, c]) => <View key={c} style={{ flex: n, backgroundColor: c }} />)}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {([[problems, 'مشكلة', 'problem', kit.badBg, kit.bad], [late, 'فحص متأخر', 'late', kit.warnBg, kit.warn], [fine, 'مستقرة', 'good', kit.okBg, kit.ok]] as const).map(([n, label, f, bg, fg]) => (
                    <Pressable key={f} onPress={() => toApiary(f)} accessibilityRole="button" style={({ pressed }) => [s.count, { backgroundColor: bg }, pressed && k.pressed]}>
                      <T w="bold" size={24} color={fg} style={{ lineHeight: 32 }}>{n}</T>
                      <T w="semi" size={15} color={fg} lines={1}>{label}</T>
                    </Pressable>
                  ))}
                </View>
              </Card>
            )}
            {due.length > 1 && <T w="bold" size={20}>بعدها</T>}
            {due.slice(1, 5).map(h => {
              const look = hiveLook[stateOf(h)]
              return (
                <Card key={h.hive_id} onPress={() => router.push(`/(app)/hive/${h.hive_id}`)} style={[k.row, { minHeight: 80 }]}>
                  <View style={[s.no, { backgroundColor: look.bg }]}><T w="bold" size={19} color={look.fg} lines={1}>{h.label}</T></View>
                  <View style={{ flex: 1 }}><T w="bold">خلية {h.label}</T><T size={16} color={kit.ink2} lines={2}>{reasons(h).join('، ')}</T></View>
                  <Ionicons name="chevron-back" size={24} color={kit.ink2} />
                </Card>
              )
            })}
            {due.length > 5 && <Button label={`كل ما يحتاج انتباه (${due.length})`} look="soft" small onPress={() => toApiary('attention')} />}
            {active.length > 0 && due.length <= 1 && !past && <Tip>لا شيء آخر مستعجل.</Tip>}
          </View>
        )}
      </ScrollView>
      <BottomBar tab="today" place={place} hives={hives} onChangePlace={() => setChoosing(true)} />
      <PlaceSheet open={choosing} onClose={() => setChoosing(false)} places={places ?? []} selected={place?.apiary_id} onSelect={choose} />
    </View>
  )
}

const s = StyleSheet.create({
  date:  { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 22, paddingHorizontal: 14, minHeight: 56, minWidth: 236 },
  pulse: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 3, backgroundColor: kit.alt },
  count: { flex: 1, borderRadius: 16, minHeight: 72, alignItems: 'center', justifyContent: 'center' },
  no:    { minWidth: 56, height: 56, paddingHorizontal: 6, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
})
