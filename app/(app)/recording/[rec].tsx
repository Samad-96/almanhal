import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, useWindowDimensions, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../../../contexts/AuthContext'
import { hives as countHives } from '../../../lib/arabic'
import type { Hive } from '../../../lib/attention'
import { loadOrder, saveOrder } from '../../../lib/order'
import { isCurrent, loadHives, loadPlaces, period, type Place } from '../../../lib/places'
import { RECORDS, spec, toRow, toValues, type Values } from '../../../lib/records'
import { analyse, discard, getRecording, type Recording, type ReviewHive, update, uuid } from '../../../lib/recordings'
import { supabase } from '../../../lib/supabase'
import { hiveStatusCls, kit } from '../../../lib/theme'
import { arrange, cleanLabel, DEFAULT_WALK, type Line, type Walk } from '../../../lib/voice'
import { DateField, OneField, TextField } from '../../../components/fields'
import { Honeycomb } from '../../../components/Honeycomb'
import { Button, Card, Chip, IconButton, k, Sheet, T, Tip } from '../../../components/kit'
import { RecordField } from '../../../components/RecordForm'
import { ScreenHead } from '../../../components/RecordList'

const FORM = spec('inspection')
const FIELDS = FORM.fields.filter(f => f.k !== 'check_date')

/** What was heard in a recording: check, correct, save. Nothing is saved before he says so. */
export default function Review() {
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const { width } = useWindowDimensions()
  const { rec: recId } = useLocalSearchParams<{ rec: string }>()
  const { session } = useAuth()
  const [rec,    setRec]    = useState<Recording | null>(null)
  const [place,  setPlace]  = useState<Place | null>(null)
  const [hives,  setHives]  = useState<Hive[] | null>(null)
  const [order,  setOrder]  = useState<Line[] | null>(null)
  const [step,   setStep]   = useState<[number, number]>([0, 0])
  const [error,  setError]  = useState<string | null>(null)
  const [busy,   setBusy]   = useState(true)
  const [saving, setSaving] = useState(false)
  const [open,   setOpen]   = useState<{ i: number; label: string; values: Values } | null>(null)
  const [walk,   setWalk]   = useState<Walk>(DEFAULT_WALK)
  const [useIt,  setUseIt]  = useState<boolean | null>(null)
  const alive = useRef(true)

  async function load() {
    setBusy(true); setError(null)
    try {
      const saved = await getRecording(recId)
      if (!saved || saved.done) { router.back(); return }
      setRec(saved)
      const [places, list, rows] = await Promise.all([loadPlaces(), loadHives(saved.apiaryId), saved.hive ? null : loadOrder(saved.apiaryId)])
      if (!alive.current) return
      setPlace(places.find(p => p.apiary_id === saved.apiaryId) ?? null); setHives(list); setOrder(rows)
      let next = await analyse(recId, list.filter(h => h.status === 'active').map(h => h.label), (a, b) => alive.current && setStep([a, b]))
      // The very first walk: the hives are created while he inspects them
      if (!list.length && next.review && next.review.hives.some(h => h.create === undefined && !h.unclear))
        next = await update(recId, { review: { ...next.review, hives: next.review.hives.map(h => ({ ...h, create: h.create ?? !h.unclear })) } })
      if (alive.current) setRec(next)
    } catch (e: any) { if (alive.current) setError(e.message) }
    if (alive.current) setBusy(false)
  }
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false } }, [])

  const byLabel = useMemo(() => new Map((hives ?? []).map(h => [cleanLabel(h.label), h])), [hives])
  const known = (h: ReviewHive) => (rec?.hive ? hives?.find(x => x.hive_id === rec.hive!.id) : byLabel.get(h.label))
  function problem(h: ReviewHive): string | null {
    const hit = known(h)
    if (hit && hit.status !== 'active') return `هذه الخلية مسجلة: ${hiveStatusCls[hit.status]?.label ?? hit.status}`
    if (!hit && !h.create) return 'لا توجد خلية بهذا الرقم هنا'
    return null
  }
  const list = rec?.review?.hives ?? []
  const ready = list.filter(h => !h.skip && !problem(h))
  const stuck = list.filter(h => !h.skip && problem(h))

  const setList = async (hivesNew: ReviewHive[], rows = rec!.review!.rows) => {
    const review = { hives: hivesNew, rows }
    setRec(r => ({ ...r!, review }))
    await update(recId, { review })
  }
  const patch = (i: number, p: Partial<ReviewHive>) => setList(list.map((h, n) => (n === i ? { ...h, ...p } : h)))

  function closeEdit() {
    if (!open) return
    const label = cleanLabel(open.label), old = list[open.i]
    if (!label) { Alert.alert('اكتب رقم الخلية'); return }
    if (list.some((h, n) => n !== open.i && h.label === label)) { Alert.alert(`خلية ${label} موجودة في القائمة`, 'صحّح الرقم أو احذف واحدة منهما من القائمة.'); return }
    const rows = rec!.review!.rows.map(r => ({ ...r, labels: r.labels.map(x => (x === old.label ? label : x)) }))
    const { check_date, ...values } = toRow(FORM, { ...open.values, check_date: rec!.date })
    setList(list.map((h, n) => (n === open.i ? { ...h, ...values, label, unclear: false } : h)), rows)
    setOpen(null)
  }

  // ── The picture of the place ───────────────────────────────────────────────
  // Every hive he named is drawn, also numbers that still need correcting (faded), so the rows stay as he walked them
  const isReady = (label: string) => ready.some(h => h.label === label)
  const rows = (rec?.review?.rows ?? []).map(r => ({ ...r, labels: r.labels.filter(l => list.some(h => h.label === l && !h.skip)) })).filter(r => r.labels.length)
  const heardRows = rows.length > 1
  const placed = (order ?? []).flat().filter(id => id && hives?.some(h => h.hive_id === id && h.status === 'active')).length
  const canArrange = !rec?.hive && order !== null && rows.flatMap(r => r.labels).length > 1 && (heardRows || placed === 0)
  // He said where the rows end: drawn without asking, unless he only walked past a part of them
  const arrangeIt = canArrange && (useIt ?? (heardRows && ready.length >= placed))
  const picture = arrange(rows, walk)
  const askStep = heardRows && !rows[1].step
  const asHive = (label: string): Hive => byLabel.get(label) ?? { hive_id: label, apiary_id: '', label, status: 'active', last: null }
  const heardHive = (label: string): Hive => {
    const h = list.find(x => x.label === label)!
    return { ...asHive(label), last: { check_date: rec!.date, overall_health: h.overall_health, queen_seen: h.queen_seen, brood_pattern: h.brood_pattern, honey_stores: h.honey_stores, varroa_count: h.varroa_count } }
  }

  async function save() {
    if (!rec || !session || saving) return
    setSaving(true); setError(null)
    try {
      const user_id = session.user.id, apiary_id = rec.apiaryId
      // Ids are fixed first. If the connection breaks, saving again cannot create anything twice.
      const all = list.map(h => (h.create && !known(h) && !h.hive_id ? { ...h, hive_id: uuid() } : h))
      await setList(all)
      const mine = all.filter(h => ready.some(x => x.inspection_id === h.inspection_id))
      const fresh = mine.filter(h => !known(h))
      if (fresh.length) {
        const { error: e } = await supabase.from('hives').upsert(fresh.map(h => ({ hive_id: h.hive_id!, label: h.label, status: 'active', origin: 'unknown', user_id, apiary_id })), { onConflict: 'hive_id', ignoreDuplicates: true })
        if (e) throw new Error(e.message)
      }
      const idOf = (h: ReviewHive) => known(h)?.hive_id ?? h.hive_id!
      const { error: e } = await supabase.from('inspections').upsert(mine.map(h => ({
        inspection_id: h.inspection_id, user_id, apiary_id, hive_id: idOf(h), check_date: rec.date,
        overall_health: h.overall_health, queen_seen: h.queen_seen, brood_pattern: h.brood_pattern, honey_stores: h.honey_stores,
        population_strength: h.population_strength, varroa_count: h.varroa_count, notes: h.notes,
      })), { onConflict: 'inspection_id', ignoreDuplicates: true })
      if (e) throw new Error(e.message)
      if (arrangeIt) await saveOrder(apiary_id, user_id, picture.map(r => r.map(l => (l && isReady(l) ? idOf(mine.find(h => h.label === l)!) : null))).filter(r => r.some(x => x)))
      const rest = all.filter(h => !h.skip && !mine.includes(h))
      await update(recId, rest.length ? { review: { hives: rest, rows: [] } } : { done: true })
      Alert.alert('حُفظ', `${countHives(mine.length)}${rest.length ? `. بقي ${rest.length} يحتاج تصحيح الرقم، وهو محفوظ في الهاتف.` : ''}`)
      router.dismissTo(`/(app)/apiary/${apiary_id}` as any)
    } catch (e: any) { setError(`لم يكتمل الحفظ. كل شيء ما زال في الهاتف، حاول مرة أخرى. ${e.message}`) }
    setSaving(false)
  }

  const remove = () => Alert.alert('حذف التسجيل؟', 'سيُحذف الصوت وما لم يُحفظ من الفحوصات.', [
    { text: 'رجوع', style: 'cancel' },
    { text: 'نعم، احذف', style: 'destructive', onPress: async () => { await discard(recId); router.back() } },
  ])

  const yesNo = (yes: string, no: string) => [{ value: 'yes', label: yes }, { value: 'no', label: no }]
  const title = rec?.hive ? `خلية ${rec.hive.label}` : 'مراجعة الفحص'
  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title={title} sub={place ? `${place.name} · ${period(place)}${isCurrent(place) ? '' : ' · موسم سابق'}` : undefined}
        right={<IconButton icon="trash-outline" label="حذف التسجيل" dark onPress={remove} />} />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 40 + bottom }]} keyboardShouldPersistTaps="handled">
        {busy && (
          <Card style={{ gap: 14, alignItems: 'center', paddingVertical: 34 }}>
            <ActivityIndicator color={kit.honey} size="large" />
            <T w="bold" size={21}>أستمع إلى ما قلته…</T>
            {step[1] > 1 && <T color={kit.ink2}>الجزء {step[0] + 1} من {step[1]}</T>}
            <T size={16} color={kit.ink2} style={{ textAlign: 'center' }}>التسجيل محفوظ في هاتفك. يمكنك الخروج والعودة لاحقاً.</T>
          </Card>
        )}
        {error && (
          <Card style={{ gap: 12 }}>
            <T w="bold" size={20}>{error}</T>
            <T size={16} color={kit.ink2}>التسجيل محفوظ في هاتفك.</T>
            {!busy && (!rec?.review || !hives) && <Button label="حاول الآن" icon="refresh" small onPress={load} />}
            <Button label="لاحقاً" look="soft" small onPress={() => router.back()} />
          </Card>
        )}
        {!busy && rec?.review && hives && (
          <>
            {list.length === 0 && (
              <Card style={{ gap: 12 }}>
                <T w="bold" size={20}>لم أسمع أي خلية في التسجيل.</T>
                <Button label="سجّل من جديد" icon="mic" small onPress={() => router.replace(`/(app)/apiary/${rec.apiaryId}/voice-inspection` as any)} />
              </Card>
            )}
            {stuck.length > 0 && <Tip look="bad">{stuck.length === 1 ? 'رقم واحد يحتاج تصحيحاً' : `${stuck.length} أرقام تحتاج تصحيحاً`}</Tip>}
            {list.map((h, i) => {
              const why = problem(h), added = !known(h) && h.create
              return (
                <Card key={h.inspection_id} onPress={() => setOpen({ i, label: h.label, values: toValues(FORM, h) })} label={`خلية ${h.label}، تصحيح`} style={[{ gap: 10 }, h.skip && { opacity: 0.45 }]}>
                  <View style={k.row}>
                    <View style={[k.icon, { width: 'auto', minWidth: 60, paddingHorizontal: 8 }, why && !h.skip ? { backgroundColor: kit.badBg } : null]}><T w="bold" size={22} lines={1}>{h.label}</T></View>
                    <View style={{ flex: 1 }}>
                      <T w="bold" lines={4}>{RECORDS.inspection.line(h) || 'فحص بدون تفاصيل'}</T>
                      {h.skip ? <T size={16} color={kit.ink2}>لن تُحفظ</T>
                        : why ? <T size={16} w="bold" color={kit.bad}>{why}</T>
                        : h.unclear ? <T size={16} w="bold" color={kit.warn}>لم أسمعها بوضوح، تأكد منها</T>
                        : added ? <T size={16} color={kit.ok}>خلية جديدة، ستُضاف</T> : null}
                    </View>
                    <Ionicons name="create-outline" size={24} color={kit.ink2} />
                  </View>
                  {why && !h.skip && !known(h) && <Button label={`أضف خلية ${h.label}`} icon="add" look="soft" small onPress={() => patch(i, { create: true })} />}
                </Card>
              )
            })}

            {canArrange && (
              <Card style={{ gap: 14 }}>
                <T w="bold" size={20}>هكذا تقف الخلايا؟</T>
                <Honeycomb hives={[]} rows={picture.map(r => r.map(l => (l ? heardHive(l) : null)))} width={Math.min(width, 520) - 72} dim={h => !isReady(h.label)} onPress={h => { const i = list.findIndex(x => x.label === h.label); setOpen({ i, label: list[i].label, values: toValues(FORM, list[i]) }) }} />
                {rows.some(r => r.labels.some(l => !isReady(l))) && <Tip>الخلايا الباهتة رقمها غير معروف هنا. صحّحها أو أضفها أولاً لتُحفظ في مكانها.</Tip>}
                <View style={[k.row, { flexWrap: 'wrap' }]}>
                  <Chip label="نعم، احفظ هذا الترتيب" on={arrangeIt} onPress={() => setUseIt(true)} />
                  <Chip label="لا تحفظه" on={!arrangeIt} onPress={() => setUseIt(false)} />
                </View>
                    {!heardRows && (
                      <View style={k.between}>
                        <T w="bold">كم خلية في الصف؟</T>
                        <View style={k.row}>
                          <IconButton icon="remove" label="أقل" onPress={() => setWalk(w => ({ ...w, perRow: Math.max(2, w.perRow - 1) }))} />
                          <T w="bold" size={24}>{walk.perRow}</T>
                          <IconButton icon="add" label="أكثر" onPress={() => setWalk(w => ({ ...w, perRow: Math.min(20, w.perRow + 1) }))} />
                        </View>
                      </View>
                    )}
                    <OneField label="من أين بدأت الصف الأول؟" required options={[{ value: 'right', label: 'من اليمين' }, { value: 'left', label: 'من اليسار' }]} value={walk.from} onChange={v => setWalk(w => ({ ...w, from: v as Walk['from'] }))} />
                    {(!heardRows || askStep) && <OneField label="أين الصف الثاني؟" required options={[{ value: 'up', label: 'إلى الأعلى' }, { value: 'down', label: 'إلى الأسفل' }]} value={walk.step} onChange={v => setWalk(w => ({ ...w, step: v as Walk['step'] }))} />}
                    <OneField label="كيف تمشي في الصف التالي؟" required options={yesNo('أرجع من نهايته', 'أبدأ من البداية')} value={walk.back ? 'yes' : 'no'} onChange={v => setWalk(w => ({ ...w, back: v === 'yes' }))} />
              </Card>
            )}

            {list.length > 0 && (
              <>
                <DateField label="تاريخ الفحص" required value={rec.date} onChange={async date => { if (date) { setRec(r => ({ ...r!, date })); await update(recId, { date }) } }} />
                {ready.length > 0 && <Button label={saving ? 'أحفظ…' : `احفظ ${countHives(ready.length)}`} icon="checkmark" onPress={save} />}
                <Button label="لاحقاً" look="soft" small onPress={() => router.back()} />
              </>
            )}
          </>
        )}
      </ScrollView>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `تصحيح خلية ${list[open.i]?.label ?? ''}` : undefined}>
        {open && (
          <View style={{ gap: 22 }}>
            {!rec?.hive && <TextField label="رقم الخلية" required phone value={open.label} onChange={label => setOpen({ ...open, label })} />}
            {FIELDS.map(f => <RecordField key={f.k} f={f} values={open.values} onChange={v => setOpen({ ...open, values: { ...open.values, [f.k]: v } })} />)}
            <Button label="تم" icon="checkmark" onPress={closeEdit} />
            <Button label={list[open.i]?.skip ? 'أعدها إلى القائمة' : 'لا تحفظ هذه الخلية'} look="soft" small onPress={() => { patch(open.i, { skip: !list[open.i].skip }); setOpen(null) }} />
          </View>
        )}
      </Sheet>
    </View>
  )
}
