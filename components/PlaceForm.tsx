import { useEffect, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { todayISO } from '../lib/attention'
import { SYRIAN_MONTHS } from '../lib/dates'
import { rememberPlace } from '../lib/places'
import { supabase } from '../lib/supabase'
import { DateField, Field, NumberField, OneField, type Option, TextField } from './fields'
import { FormScreen } from './FormScreen'
import { Button, Tip } from './kit'
import type { Point } from './BeeMap'
import { PickPoint, whereAmI } from './PickPoint'

const YES_NO: Option[] = [{ value: 'yes', label: 'نعم' }, { value: 'no', label: 'لا' }]
const FREQ:   Option[] = [{ value: 'one-time', label: 'مرة واحدة' }, { value: 'monthly', label: 'شهري' }, { value: 'seasonal', label: 'موسمي' }]
const RISK:   Option[] = [{ value: 'low', label: 'منخفض' }, { value: 'medium', label: 'متوسط' }, { value: 'high', label: 'عالٍ' }]
const ROAD:   Option[] = [{ value: 'good', label: 'جيد' }, { value: 'rough', label: 'وعر' }, { value: '4x4', label: 'رباعي فقط' }]
const MONTHS: Option[] = SYRIAN_MONTHS.map((label, i) => ({ value: String(i + 1), label }))
const text = (x: unknown) => (x == null ? '' : String(x))

/** A new place, or the place `id`. Asks little first; the rest is behind one button. */
export function PlaceForm({ mode }: { mode: 'add' | 'edit' }) {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const [v, setV] = useState({
    name: '', start: mode === 'add' ? todayISO() : '', end: '', lat: '', lng: '', owner: null as string | null, hostName: '', hostPhone: '', fee: '', freq: null as string | null,
    region: '', flora: '', water: null as string | null, risk: null as string | null, road: null as string | null, bloomFrom: null as string | null, bloomTo: null as string | null,
  })
  const [more,     setMore]     = useState(mode === 'edit')
  const [loading,  setLoading]  = useState(mode === 'edit')
  const [failed,   setFailed]   = useState(false)
  const [busy,     setBusy]     = useState(false)
  const [locating, setLocating] = useState(false)
  const [dirty,    setDirty]    = useState(false)
  const [onMap,    setOnMap]    = useState(false)
  const [gap,      setGap]      = useState(false)
  const [error,    setError]    = useState<string | null>(null)

  useEffect(() => {
    if (mode === 'add') return
    supabase.from('apiaries').select('*').eq('apiary_id', id).single().then(({ data: a, error: err }) => {
      if (err) { setError(`لا أستطيع التحميل الآن. ${err.message}`); setFailed(true) }
      else setV({
        name: text(a.name), start: text(a.season_start), end: text(a.season_end), lat: text(a.gps_lat), lng: text(a.gps_lng),
        owner: a.host_name || a.host_phone || a.host_fee_amount ? 'yes' : null, hostName: text(a.host_name), hostPhone: text(a.host_phone), fee: text(a.host_fee_amount), freq: a.host_fee_frequency,
        region: text(a.region), flora: text(a.target_flora), water: a.water_source == null ? null : a.water_source ? 'yes' : 'no', risk: a.pesticide_risk, road: a.road_access,
        bloomFrom: a.flora_bloom_start ? String(a.flora_bloom_start) : null, bloomTo: a.flora_bloom_end ? String(a.flora_bloom_end) : null,
      })
      setLoading(false)
    })
  }, [])

  const set = (key: keyof typeof v) => (x: any) => { setV(p => ({ ...p, [key]: x })); setDirty(true); if (key === 'name') setGap(false) }

  const setPoint = (p: Point) => { setV(x => ({ ...x, lat: p.lat.toFixed(6), lng: p.lng.toFixed(6) })); setDirty(true) }
  async function here() { setLocating(true); const p = await whereAmI(); if (p) setPoint(p); setLocating(false) }

  async function save() {
    if (failed) return
    if (!v.name.trim()) { setGap(true); setError('أكمل الحقول المحددة بالأحمر.'); return }
    if (v.end && v.start && v.end < v.start) { setError('تاريخ المغادرة قبل تاريخ الوصول.'); return }
    setBusy(true); setError(null)
    const host = v.owner === 'yes', fee = host && v.fee ? Number(v.fee) : null
    const row = {
      name: v.name.trim(), season_start: v.start || null, season_end: v.end || null,
      gps_lat: v.lat ? Number(v.lat) : null, gps_lng: v.lng ? Number(v.lng) : null,
      host_name: (host && v.hostName.trim()) || null, host_phone: (host && v.hostPhone.trim()) || null, host_fee_amount: fee, host_fee_frequency: fee ? v.freq : null,
      region: v.region.trim() || null, target_flora: v.flora.trim() || null, water_source: v.water == null ? null : v.water === 'yes', pesticide_risk: v.risk, road_access: v.road,
      flora_bloom_start: v.bloomFrom ? Number(v.bloomFrom) : null, flora_bloom_end: v.bloomTo ? Number(v.bloomTo) : null,
    }
    const res = mode === 'edit'
      ? await supabase.from('apiaries').update(row).eq('apiary_id', id).select('apiary_id').single()
      : await supabase.from('apiaries').insert({ ...row, user_id: session!.user.id }).select('apiary_id').single()
    setBusy(false)
    if (res.error) { setError(`لم يُحفظ. ما كتبته ما زال هنا، حاول مرة أخرى. ${res.error.message}`); return }
    if (mode === 'add') await rememberPlace(res.data.apiary_id)
    router.back()
  }

  return (
    <FormScreen title={mode === 'add' ? 'مكان جديد' : 'تعديل المكان'} loading={loading} busy={busy} dirty={dirty} error={error} onSave={save}>
      {!failed && (
        <>
          <TextField label="اسم المكان" required error={gap} value={v.name} onChange={set('name')} placeholder="مثال: الغاب" />
          <DateField label="تاريخ وصول الخلايا" value={v.start} onChange={set('start')} />
          <Field label="أين هو؟">
            {v.lat ? <Tip look="ok">الموقع محفوظ</Tip> : null}
            <Button label={locating ? 'أبحث عن موقعك…' : v.lat ? 'تحديث: موقعي الآن' : 'موقعي الآن'} icon="location-outline" look="soft" small onPress={() => { if (!locating) here() }} />
            <Button label="اختر على الخريطة" icon="map-outline" look="soft" small onPress={() => setOnMap(true)} />
            {onMap && <PickPoint start={v.lat && v.lng ? { lat: Number(v.lat), lng: Number(v.lng) } : null} onClose={() => setOnMap(false)} onPick={p => { setPoint(p); setOnMap(false) }} />}
          </Field>
          <OneField label="هل للأرض صاحب؟" options={YES_NO} value={v.owner} onChange={set('owner')} />
          {v.owner === 'yes' && (
            <>
              <TextField label="اسم صاحب الأرض" value={v.hostName} onChange={set('hostName')} />
              <TextField label="هاتفه" phone value={v.hostPhone} onChange={set('hostPhone')} />
              <NumberField label="الأجار المتفق عليه" unit="ل.س" value={v.fee} onChange={set('fee')} />
              {Number(v.fee) > 0 && <OneField label="كيف يُدفع؟" options={FREQ} value={v.freq} onChange={set('freq')} />}
            </>
          )}
          {!more && <Button label="تفاصيل أكثر" icon="chevron-down" look="soft" small onPress={() => setMore(true)} />}
          {more && (
            <>
              <TextField label="المنطقة" value={v.region} onChange={set('region')} placeholder="مثال: ريف حماة" />
              <TextField label="النباتات" value={v.flora} onChange={set('flora')} placeholder="مثال: يانسون، زعتر" />
              <OneField label="ماء قريب؟" options={YES_NO} value={v.water} onChange={set('water')} />
              <OneField label="خطر المبيدات" options={RISK} value={v.risk} onChange={set('risk')} />
              <OneField label="الطريق" options={ROAD} value={v.road} onChange={set('road')} />
              <OneField label="بداية الإزهار" options={MONTHS} value={v.bloomFrom} onChange={set('bloomFrom')} />
              <OneField label="نهاية الإزهار" options={MONTHS} value={v.bloomTo} onChange={set('bloomTo')} />
              <DateField label="تاريخ المغادرة" hint="اتركه فارغاً ما دامت الخلايا هناك" value={v.end} onChange={set('end')} />
            </>
          )}
        </>
      )}
    </FormScreen>
  )
}
