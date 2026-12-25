// The bar at the bottom of the main screens, with the + menu.
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { byLabel, type Hive } from '../lib/attention'
import { period, type Place } from '../lib/places'
import { kit } from '../lib/theme'
import { Button, Card, type IconName, k, shadow, Sheet, T, Tip } from './kit'

type Tab = 'today' | 'apiary' | 'results'
type HiveForm = { path: string; title: string }

export const BAR_SPACE = 120

export function BottomBar({ tab, place, hives, onChangePlace }: { tab: Tab; place: Place | null; hives: Hive[]; onChangePlace: () => void }) {
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const [menu, setMenu] = useState(false)
  const [pick, setPick] = useState<HiveForm | null>(null)

  const open = (path: string) => { setMenu(false); setPick(null); router.push(path as any) }
  const inPlace = (path: string) => () => place && open(`/(app)/apiary/${place.apiary_id}/${path}`)
  const forHive = (path: string, title: string) => () => { setMenu(false); setPick({ path, title }) }

  const go = (t: Tab) => {
    if (t === tab) return
    if (t === 'today') router.dismissTo('/(app)')
    else if (t === 'results') router.push('/(app)/cost-per-kg')
    else router.push((place ? `/(app)/apiary/${place.apiary_id}` : '/(app)/apiary/add') as any)
  }
  const item = (t: Tab, label: string, icon: IconName) => (
    <Pressable onPress={() => go(t)} accessibilityRole="tab" accessibilityState={{ selected: t === tab }} style={[b.item, t === tab && { backgroundColor: kit.alt }]}>
      <Ionicons name={icon} size={26} color={t === tab ? '#B45309' : kit.ink2} />
      <T w="semi" size={15} color={t === tab ? kit.ink : kit.ink2} lines={1} style={{ lineHeight: 21, alignSelf: 'stretch', textAlign: 'center' }}>{label}</T>
    </Pressable>
  )

  const entries: [string, IconName, () => void][] = [
    ['مصروف',      'cash-outline',      forHive('add-expense', 'مصروف لأي خلية؟')],
    ['علاج',       'medkit-outline',    forHive('add-treatment', 'علاج لأي خلية؟')],
    ['حصاد',       'water-outline',     inPlace('add-harvest')],
    ['زيارة',      'car-outline',       inPlace('add-visit')],
    ['أجار الأرض', 'home-outline',      inPlace('add-host-payment')],
    ['فحص يدوي',   'clipboard-outline', forHive('add-inspection', 'فحص أي خلية؟')],
    ['خلية جديدة', 'add-circle-outline', inPlace('add-hive')],
    ['نقل خلايا',  'swap-horizontal',   inPlace('move-hives')],
  ]
  const active = hives.filter(h => h.status === 'active').sort(byLabel)

  return (
    <>
      <View style={[b.bar, { bottom: 12 + bottom }]} accessibilityRole="tablist">
        {item('today', 'اليوم', 'sunny-outline')}
        {item('apiary', 'المنحل', 'grid-outline')}
        <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="إضافة" style={({ pressed }) => [b.add, k.glow, pressed && k.pressed]}>
          <Ionicons name="add" size={36} color={kit.ink} />
        </Pressable>
        {item('results', 'النتائج', 'stats-chart-outline')}
      </View>

      <Sheet open={menu} onClose={() => setMenu(false)} title="ماذا تضيف؟">
        {place && (
          <>
            <Card style={[k.between, { borderRadius: 18 }]} onPress={() => { setMenu(false); onChangePlace() }} label={`يُضاف إلى ${place.name}، تغيير`}>
              <View style={{ flex: 1 }}><T size={15} color={kit.ink2}>يُضاف إلى</T><T w="bold" lines={1}>{place.name} · {period(place)}</T></View>
              <T size={16} color={kit.ink2}>تغيير</T>
            </Card>
            <Button label="فحص بالصوت" icon="mic" onPress={inPlace('voice-inspection')} />
            <View style={b.grid}>
              {entries.map(([label, icon, onPress]) => (
                <Card key={label} onPress={onPress} style={b.entry}>
                  <Ionicons name={icon} size={26} color={kit.ink} />
                  <T w="semi" size={17} style={{ flexShrink: 1 }}>{label}</T>
                </Card>
              ))}
            </View>
          </>
        )}
        <Button label="مكان جديد" icon="location-outline" look="soft" small onPress={() => open('/(app)/apiary/add')} />
      </Sheet>

      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.title}>
        {active.length === 0
          ? <Tip>لا توجد خلايا نشطة في هذا المكان بعد.</Tip>
          : (
            <View style={b.grid}>
              {active.map(h => (
                <Pressable key={h.hive_id} onPress={() => pick && open(`/(app)/hive/${h.hive_id}/${pick.path}`)} accessibilityRole="button" accessibilityLabel={`خلية ${h.label}`}
                  style={({ pressed }) => [b.hive, pressed && k.pressed]}>
                  <T w="bold" size={20} lines={1}>{h.label}</T>
                </Pressable>
              ))}
            </View>
          )}
      </Sheet>
    </>
  )
}

const b = StyleSheet.create({
  bar:   { position: 'absolute', left: 16, right: 16, backgroundColor: kit.card, borderRadius: 28, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 4, ...shadow, elevation: 12 },
  item:  { flex: 1, minHeight: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  add:   { width: 68, height: 68, borderRadius: 34, backgroundColor: kit.honey, alignItems: 'center', justifyContent: 'center', marginTop: -36, marginHorizontal: 4 },
  grid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  entry: { flexBasis: '47%', flexGrow: 1, minHeight: 72, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  hive:  { width: '22.6%', minHeight: 64, borderRadius: 18, backgroundColor: kit.card, alignItems: 'center', justifyContent: 'center', ...shadow },
})
