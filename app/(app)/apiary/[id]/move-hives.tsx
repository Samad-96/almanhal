import { useCallback, useRef, useState } from 'react'
import { Alert, Pressable, StyleSheet, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../../../../contexts/AuthContext'
import { hives as countHives } from '../../../../lib/arabic'
import { byLabel, type Hive, todayISO } from '../../../../lib/attention'
import { isCurrent, loadHives, loadPlaces, period, type Place, rememberPlace } from '../../../../lib/places'
import { supabase } from '../../../../lib/supabase'
import { kit } from '../../../../lib/theme'
import { DateField, Field, NumberField, OneField, TextField } from '../../../../components/fields'
import { FormScreen } from '../../../../components/FormScreen'
import { Button, Card, Chip, k, shadow, T, Tip } from '../../../../components/kit'

/** Move hives to another place. All are selected at first, because they usually move together. */
export default function MoveHives() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const [hives,  setHives]  = useState<Hive[]>([])
  const [places, setPlaces] = useState<Place[]>([])
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [to,     setTo]     = useState<string | null>(null)
  const [v, setV] = useState({ date: todayISO(), ended: 'yes' as string | null, driver: '', car: '', fee: '', fuel: '', km: '', notes: '' })
  const [loading, setLoading] = useState(true)
  const [busy,    setBusy]    = useState(false)
  const [dirty,   setDirty]   = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const first = useRef(true)
  // Set once the hives have moved: a retry then only saves what is still missing
  const moved = useRef(false)

  useFocusEffect(useCallback(() => {
    if (moved.current) return
    (async () => {
      try {
        const [h, p] = await Promise.all([loadHives(id), loadPlaces()])
        const active = h.filter(x => x.status === 'active').sort(byLabel)
        setHives(active); setPlaces(p); setError(null)
        if (first.current) { setChosen(new Set(active.map(x => x.hive_id))); first.current = false }
      } catch (e: any) { setError(`لا أستطيع التحميل الآن. ${e.message}`) }
      setLoading(false)
    })()
  }, [id]))

  const here = places.find(p => p.apiary_id === id)
  const target = places.find(p => p.apiary_id === to)
  const all = chosen.size === hives.length
  const asksEnd = all && !!here && isCurrent(here)
  const set = (key: keyof typeof v) => (x: any) => { setV(p => ({ ...p, [key]: x })); setDirty(true) }
  const toggle = (h: string) => { setChosen(p => { const n = new Set(p); n.has(h) ? n.delete(h) : n.add(h); return n }); setDirty(true) }

  async function save() {
    if (!chosen.size) { setError('اختر خلية واحدة على الأقل.'); return }
    if (!target) { setError('اختر المكان الجديد.'); return }
    setBusy(true); setError(null)
    const ids = [...chosen]
    const fail = (m: string) => { setBusy(false); setError(m) }

    if (!moved.current) {
      const { error: err } = await supabase.from('hives').update({ apiary_id: to }).in('hive_id', ids)
      if (err) { fail(`لم تُنقل الخلايا. ${err.message}`); return }
      moved.current = true
    }
    // One row per hive, each with the full cost: the cost screens count every trip once
    const { error: err } = await supabase.from('transit_logs').insert(ids.map(hive_id => ({
      user_id: session!.user.id, hive_id, from_apiary_id: id, to_apiary_id: to, moved_at: v.date,
      driver_name: v.driver.trim() || null, vehicle_info: v.car.trim() || null, driver_cost: v.fee ? Number(v.fee) : null, fuel_cost: v.fuel ? Number(v.fuel) : null,
      distance_km: v.km ? Number(v.km) : null, transit_notes: v.notes.trim() || null,
    })))
    if (err) { fail(`انتقلت الخلايا، لكن تكاليف النقل لم تُحفظ. اضغط حفظ مرة أخرى. ${err.message}`); return }
    const end = asksEnd && v.ended === 'yes' ? await supabase.from('apiaries').update({ season_end: v.date }).eq('apiary_id', id) : null
    await rememberPlace(to!)
    setBusy(false)
    Alert.alert('تم النقل', `انتقلت ${countHives(ids.length)} إلى ${target.name}.${end?.error ? `\nلم أستطع إنهاء الموسم القديم. يمكنك ذلك من تعديل المكان.` : ''}`,
      [{ text: 'حسناً', onPress: () => router.dismissTo('/(app)') }], { cancelable: false })
  }

  return (
    <FormScreen title="نقل خلايا" sub={here ? `من ${here.name} · ${period(here)}` : ''} loading={loading} busy={busy} dirty={dirty} error={error} save="نقل" onSave={save}>
      {hives.length === 0 ? <Tip>لا خلايا نشطة هنا لنقلها.</Tip> : (
        <>
          <Field label="أي خلايا؟" required>
            <View style={k.between}>
              <T w="bold">{chosen.size} من {hives.length}</T>
              <Chip label={all ? 'إلغاء الكل' : 'اختيار الكل'} onPress={() => { setChosen(all ? new Set() : new Set(hives.map(h => h.hive_id))); setDirty(true) }} />
            </View>
            <View style={s.grid}>
              {hives.map(h => {
                const on = chosen.has(h.hive_id)
                return (
                  <Pressable key={h.hive_id} onPress={() => toggle(h.hive_id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`خلية ${h.label}`} style={[s.hive, on && { backgroundColor: kit.ink }]}>
                    <T w="bold" size={18} color={on ? '#fff' : kit.ink} lines={1}>{h.label}</T>
                  </Pressable>
                )
              })}
            </View>
          </Field>
          <Field label="إلى أين؟" required>
            {places.filter(p => p.apiary_id !== id).map(p => (
              <Card key={p.apiary_id} onPress={() => { setTo(p.apiary_id); setDirty(true) }} style={[k.row, { minHeight: 72 }, to === p.apiary_id && { backgroundColor: kit.ink }]}>
                <View style={{ flex: 1 }}>
                  <T w="bold" color={to === p.apiary_id ? '#fff' : kit.ink} lines={1}>{p.name}</T>
                  <T size={16} color={to === p.apiary_id ? kit.onDark : kit.ink2}>{period(p)}{isCurrent(p) ? '' : ' · موسم سابق'}</T>
                </View>
                {to === p.apiary_id && <Ionicons name="checkmark" size={28} color={kit.honey} />}
              </Card>
            ))}
            <Button label="مكان جديد" icon="add" look="soft" small onPress={() => router.push('/(app)/apiary/add')} />
          </Field>
          <DateField label="متى؟" required value={v.date} onChange={set('date')} />
          {asksEnd && <OneField label={`هل انتهى الموسم في ${here!.name}؟`} required options={[{ value: 'yes', label: 'نعم' }, { value: 'no', label: 'لا' }]} value={v.ended} onChange={set('ended')} />}
          <NumberField label="أجرة السائق" unit="ل.س" value={v.fee} onChange={set('fee')} />
          <NumberField label="الوقود" unit="ل.س" value={v.fuel} onChange={set('fuel')} />
          <NumberField label="المسافة" unit="كم" decimals value={v.km} onChange={set('km')} />
          <TextField label="اسم السائق" value={v.driver} onChange={set('driver')} />
          <TextField label="المركبة" value={v.car} onChange={set('car')} />
          <TextField label="ملاحظات" long value={v.notes} onChange={set('notes')} />
        </>
      )}
    </FormScreen>
  )
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hive: { width: '18%', flexGrow: 1, maxWidth: 80, minHeight: 58, borderRadius: 16, backgroundColor: kit.card, alignItems: 'center', justifyContent: 'center', ...shadow },
})
