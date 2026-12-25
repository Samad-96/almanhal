import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../../../lib/supabase'
import { visits } from '../../../../lib/arabic'
import { byLabel, dueHives, type Hive, stateOf } from '../../../../lib/attention'
import { useAuth } from '../../../../contexts/AuthContext'
import { loadOrder, saveOrder } from '../../../../lib/order'
import { type Line, rearrange } from '../../../../lib/voice'
import { isCurrent, loadHives, loadPlaces, period, type Place, rememberPlace } from '../../../../lib/places'
import { hiveLook, kit } from '../../../../lib/theme'
import { Button, Card, Chip, Hero, IconButton, type IconName, k, T, Tip } from '../../../../components/kit'
import { BAR_SPACE, BottomBar } from '../../../../components/BottomBar'
import { HiveCard } from '../../../../components/HiveCard'
import { Honeycomb } from '../../../../components/Honeycomb'
import { Waiting } from '../../../../components/Waiting'
import { PlaceSheet } from '../../../../components/PlaceSheet'

type Show = 'all' | 'attention' | 'problem' | 'late' | 'good'
const EMPTY = { visits: 0, kg: 0, rent: 0 }
const fmt = (n: number) => n.toLocaleString('en-US')

/** المنحل: all hives of one place as a honeycomb. */
export default function Apiary() {
  const router = useRouter()
  const { id, show: wanted } = useLocalSearchParams<{ id: string; show?: Show }>()
  const { width } = useWindowDimensions()
  const [places,  setPlaces]  = useState<Place[]>([])
  const [hives,   setHives]   = useState<Hive[]>([])
  const [totals,  setTotals]  = useState(EMPTY)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error,   setError]   = useState<string | null>(null)
  const [show,    setShow]    = useState<Show>(wanted ?? 'all')
  const [openId,  setOpenId]  = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const { session } = useAuth()
  const [order,   setOrder]   = useState<Line[] | null>(null)
  const [moving,  setMoving]  = useState<{ rows: Line[]; first: string | null } | null>(null)

  const load = useCallback(async () => {
    try {
      const [all, h, seen, harvests, rent, rows] = await Promise.all([
        loadPlaces(), loadHives(id),
        supabase.from('visit_logs').select('visit_id', { count: 'exact', head: true }).eq('apiary_id', id),
        supabase.from('harvests').select('kg_total').eq('apiary_id', id),
        supabase.from('host_payments').select('amount').eq('apiary_id', id),
        loadOrder(id),
      ])
      const failed = seen.error ?? harvests.error ?? rent.error
      if (failed) throw new Error(failed.message)
      setPlaces(all); setHives(h.sort(byLabel)); setOrder(rows); setMoving(null)
      setTotals({
        visits: seen.count ?? 0,
        kg:   (harvests.data ?? []).reduce((t, r) => t + Number(r.kg_total ?? 0), 0),
        rent: (rent.data ?? []).reduce((t, r) => t + Number(r.amount ?? 0), 0),
      })
      setLoadedId(id); setError(null)
      rememberPlace(id)
    } catch (e: any) { setError(e.message) }
  }, [id])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const ready = loadedId === id
  const place = places.find(p => p.apiary_id === id) ?? null
  const current = !!place && isCurrent(place)
  const attention = useMemo(() => new Set(dueHives(hives).map(h => h.hive_id)), [hives])
  const shown = useMemo(() => hives.filter(h => {
    const st = stateOf(h)
    return show === 'all' || (show === 'attention' ? attention.has(h.hive_id) : show === 'good' ? st === 'good' || st === 'fair' : st === show)
  }), [hives, show, attention])
  // The real standing order, once he walked past them. Filters then only fade the others.
  const byId = useMemo(() => new Map(hives.map(h => [h.hive_id, h])), [hives])
  const rows = (moving?.rows ?? order ?? []).map(r => r.map(x => { const h = x ? byId.get(x) : null; return h?.status === 'active' ? h : null })).filter(r => r.some(h => h))
  const placedIds = new Set(rows.flat().map(h => h?.hive_id))
  const loose = (moving ? hives.filter(h => h.status === 'active') : shown).filter(h => !placedIds.has(h.hive_id))
  const visible = new Set(shown.map(h => h.hive_id))

  function tap(h: Hive) {
    if (!moving) { setOpenId(h.hive_id); if (!visible.has(h.hive_id)) setShow('all'); return }
    if (!moving.first) setMoving({ ...moving, first: h.hive_id })
    else setMoving({ rows: rearrange(moving.rows, moving.first, h.hive_id), first: null })
  }
  async function keepOrder() {
    try { await saveOrder(id, session!.user.id, rows.map(r => r.map(h => h?.hive_id ?? null))); await load() }
    catch (e: any) { Alert.alert('لم يُحفظ الترتيب', e.message) }
  }

  const open = shown.find(h => h.hive_id === openId) ?? null

  function step(n: 1 | -1) {
    const i = shown.findIndex(h => h.hive_id === openId)
    setOpenId(shown[(i + n + shown.length) % shown.length].hive_id)
  }

  const comb = Math.min(width, 520) - 40
  const go = (path: string) => router.push(`/(app)/apiary/${id}/${path}` as any)

  function deleteHive(h: Hive) {
    Alert.alert('حذف الخلية', `هل تريد حذف خلية "${h.label}" وجميع فحوصاتها وسجلاتها؟ لا يمكن التراجع.`, [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: async () => {
        setOpenId(null)
        for (const table of ['inspections', 'health_treatments', 'hive_expenses', 'harvests', 'transit_logs', 'hives']) {
          const { error: err } = await supabase.from(table).delete().eq('hive_id', h.hive_id)
          if (err) { Alert.alert('لم يكتمل الحذف', err.message); break }
        }
        load()
      } },
    ])
  }

  function deletePlace() {
    Alert.alert('حذف المكان', `هل تريد حذف "${place?.name}" وجميع خلاياه؟ لا يمكن التراجع عن هذا الإجراء.`, [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: async () => {
        const ids = hives.map(h => h.hive_id)
        const steps = [
          () => ids.length ? supabase.from('inspections').delete().in('hive_id', ids) : null,
          () => supabase.from('hives').delete().eq('apiary_id', id),
          () => supabase.from('apiaries').delete().eq('apiary_id', id),
        ]
        for (const run of steps) {
          const res = await run()
          if (res?.error) { Alert.alert('لم يكتمل الحذف', res.error.message); load(); return }
        }
        router.dismissTo('/(app)')
      } },
    ])
  }

  function menu() {
    Alert.alert(place?.name ?? '', undefined, [
      { text: 'تعديل المكان', onPress: () => go('edit') },
      { text: 'حذف المكان', style: 'destructive', onPress: deletePlace },
      { text: 'إلغاء', style: 'cancel' },
    ])
  }

  const records: [string, string, IconName, string][] = [
    ['زيارات', visits(totals.visits), 'car-outline', 'visits'],
    ['حصاد', `${fmt(totals.kg)} كغ`, 'water-outline', 'harvests'],
    ['أجار الأرض', `${fmt(totals.rent)} ل.س`, 'home-outline', 'host-payments'],
    ['النتائج', 'التكاليف والربح', 'stats-chart-outline', '/(app)/cost-per-kg'],
    ['نقل خلايا', 'إلى مكان آخر', 'swap-horizontal', 'move-hives'],
  ]

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: BAR_SPACE + 30 }}>
        <Hero>
          <View style={k.row}>
            <Pressable onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel={`${place?.name ?? ''}، تغيير المكان`} style={{ flex: 1 }}>
              <View style={[k.row, { gap: 6 }]}>
                <T w="bold" size={26} color="#fff" lines={1} style={{ flexShrink: 1 }}>{place?.name ?? '…'}</T>
                <Ionicons name="chevron-down" size={24} color={kit.onDark} />
              </View>
              {place && <T size={17} color={kit.onDark} lines={1}>{period(place)}{current ? '' : ' · موسم سابق'}{place.region ? ` · ${place.region}` : ''}</T>}
            </Pressable>
            <IconButton icon="create-outline" label="تعديل المكان أو حذفه" dark onPress={menu} />
          </View>
          {current && hives.length > 0 && <Button label="سجّل فحص الخلايا" icon="mic" onPress={() => go('voice-inspection')} />}
        </Hero>

        <View style={k.body}>
          <Waiting places={places} only={id} />
          {!ready && !error && <ActivityIndicator color={kit.honey} size="large" style={{ marginVertical: 40 }} />}
          {error && (
            <Card style={{ gap: 12 }}>
              <T w="bold" size={20}>لا أستطيع التحميل الآن</T>
              <T size={16} color={kit.ink2}>{error}</T>
              <Button label="إعادة المحاولة" icon="refresh" small onPress={load} />
            </Card>
          )}
          {ready && !error && (
            <>
              {hives.length === 0
                ? <Card style={{ gap: 12 }}><T w="bold" size={20}>لا خلايا هنا</T>{current && <><T color={kit.ink2}>امشِ بينها وقل رقم كل خلية وحالتها، فأضيفها وحدي.</T><Button label="ابدأ أول فحص بالصوت" icon="mic" onPress={() => go('voice-inspection')} /><Button label="خلية جديدة" icon="add" look="soft" small onPress={() => go('add-hive')} /></>}</Card>
                : (
                  <>
                    <View style={s.wrap}>
                      <Chip label="الكل" on={show === 'all'} onPress={() => setShow('all')} />
                      <Chip label="تحتاج انتباه" count={attention.size} on={['attention', 'problem', 'late'].includes(show)} onPress={() => setShow('attention')} />
                      <Chip label="مستقرة" on={show === 'good'} onPress={() => setShow('good')} />
                    </View>
                    {moving && <Tip>{moving.first ? `اضغط الآن على الخلية التي تتبادل معها ${byId.get(moving.first)?.label}` : 'اضغط على خلية، ثم على خلية أخرى ليتبادلا المكان.'}</Tip>}
                    {rows.length > 0 && <Honeycomb hives={[]} rows={rows} width={comb} dim={h => !moving && !visible.has(h.hive_id)} picked={moving?.first} onPress={tap} />}
                    {rows.length > 0 && loose.length > 0 && <T w="bold">بلا مكان في الرسم</T>}
                    {loose.length > 0 && <Honeycomb hives={loose} width={comb} picked={moving?.first} onPress={tap} />}
                    {shown.length === 0 && <Tip>لا توجد خلايا هنا.</Tip>}
                    {moving
                      ? <View style={k.row}><Button label="احفظ الترتيب" icon="checkmark" small style={{ flex: 1.4 }} onPress={keepOrder} /><Button label="إلغاء" look="soft" small style={{ flex: 1 }} onPress={() => setMoving(null)} /></View>
                      : rows.length > 0 && current && <Button label="تصحيح ترتيب الخلايا" icon="swap-horizontal" look="soft" small onPress={() => { setShow('all'); setMoving({ rows: rows.map(r => r.map(h => h?.hive_id ?? null)), first: null }) }} />}
                    <View style={[s.wrap, { gap: 14 }]}>
                      {Object.values(hiveLook).map(l => (
                        <View key={l.label} style={[k.row, { gap: 6 }]}>
                          <View style={[s.dot, { backgroundColor: l.bg }]}><Ionicons name={l.mark} size={15} color={l.fg} /></View>
                          <T size={15} color={kit.ink2}>{l.label}</T>
                        </View>
                      ))}
                    </View>
                  </>
                )}
              <T w="bold" size={20}>سجلات المكان</T>
              <View style={s.wrap}>
                {records.map(([label, sub, icon, path]) => (
                  <Card key={path} onPress={() => (path.startsWith('/') ? router.push(path as any) : go(path))} style={s.rec}>
                    <Ionicons name={icon} size={26} color={kit.ink} />
                    <T w="bold">{label}</T>
                    <T size={16} color={kit.ink2} lines={1}>{sub}</T>
                  </Card>
                ))}
              </View>
              {current && hives.length > 0 && <Button label="خلية جديدة" icon="add" look="soft" small onPress={() => go('add-hive')} />}
            </>
          )}
        </View>
      </ScrollView>
      <BottomBar tab="apiary" place={place} hives={hives} onChangePlace={() => setChoosing(true)} />
      <HiveCard hive={open} placeName={place?.name ?? ''} onClose={() => setOpenId(null)} onStep={step} onDelete={deleteHive} />
      <PlaceSheet open={choosing} onClose={() => setChoosing(false)} places={places} selected={id}
        onSelect={p => { setShow('all'); if (p.apiary_id !== id) router.replace(`/(app)/apiary/${p.apiary_id}`) }} />
    </View>
  )
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dot:  { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E3E0D4' },
  rec:  { flexBasis: '47%', flexGrow: 1, minHeight: 108, gap: 2 },
})
