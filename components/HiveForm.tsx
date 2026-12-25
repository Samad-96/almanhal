import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { byLabel, todayISO } from '../lib/attention'
import { CATEGORY } from '../lib/records'
import { supabase } from '../lib/supabase'
import { kit } from '../lib/theme'
import { DateField, Field, NumberField, OneField, type Option, TextField } from './fields'
import { FormScreen } from './FormScreen'
import { Button, shadow, T } from './kit'

const STATUS: Option[] = [{ value: 'active', label: 'نشطة' }, { value: 'dead', label: 'ميتة' }, { value: 'sold', label: 'مباعة' }, { value: 'merged', label: 'مدمجة' }]
const ORIGIN: Option[] = [{ value: 'swarm', label: 'طرد' }, { value: 'bought', label: 'مشترى' }, { value: 'split', label: 'تقسيم' }, { value: 'unknown', label: 'غير محدد' }]
const QUEEN:  Option[] = [{ value: 'bought', label: 'نعم، مشتراة' }, { value: 'raised', label: 'نعم، تربية ذاتية' }]
const FIRST_COSTS = ['queen', 'swarm_buy', 'box', 'frames_wax', 'tools']

/** New hive (`id` = place) or an existing one (`id` = hive). */
export function HiveForm({ mode }: { mode: 'add' | 'edit' }) {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()
  const [v, setV] = useState({ label: '', status: 'active', origin: 'unknown', queen: '', parent: null as string | null, newQueen: null as string | null, queenDate: todayISO(), queenPrice: '' })
  const [costs,    setCosts]    = useState<Record<string, string>>({})
  const [withCosts, setWithCosts] = useState(false)
  const [apiaryId, setApiaryId] = useState(mode === 'add' ? id : '')
  const [others,   setOthers]   = useState<any[]>([])
  const [loading,  setLoading]  = useState(true)
  const [failed,   setFailed]   = useState(false)
  const [busy,     setBusy]     = useState(false)
  const [dirty,    setDirty]    = useState(false)
  const [gap,      setGap]      = useState(false)
  const [error,    setError]    = useState<string | null>(null)
  // A hive created in a first attempt whose costs failed: never create it twice
  const [createdId, setCreatedId] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      const hive = mode === 'edit' ? await supabase.from('hives').select('*').eq('hive_id', id).single() : null
      const place = hive?.data?.apiary_id ?? id
      const sib = await supabase.from('hives').select('*').eq('apiary_id', place)
      const err = hive?.error ?? sib.error
      if (err) { setError(`لا أستطيع التحميل الآن. ${err.message}`); setFailed(true) }
      else {
        if (hive) {
          const h = hive.data
          setV(p => ({ ...p, label: h.label ?? '', status: h.status ?? 'active', origin: h.origin ?? 'unknown', queen: h.queen_installed ?? '', parent: h.parent_hive_id ?? null }))
          setApiaryId(h.apiary_id)
        }
        setOthers((sib.data ?? []).filter(h => mode === 'add' || h.hive_id !== id).sort(byLabel as any))
      }
      setLoading(false)
    })()
  }, [])

  const set = (key: keyof typeof v) => (x: any) => { setV(p => ({ ...p, [key]: x })); setDirty(true); setGap(false) }

  async function save() {
    if (failed) return
    const label = v.label.trim()
    if (!label) { setGap(true); setError('أكمل الحقول المحددة بالأحمر.'); return }
    if (others.some(h => String(h.label).trim() === label && h.status === 'active' && h.hive_id !== createdId)) { setError(`خلية ${label} موجودة هنا من قبل.`); return }
    setBusy(true); setError(null)
    const fail = (m: string) => { setBusy(false); setError(m) }
    const row = { label, status: v.status, origin: v.origin, queen_installed: (v.newQueen ? v.queenDate : v.queen) || null, parent_hive_id: v.origin === 'split' ? v.parent : null }

    const hiveId = mode === 'edit' ? id : createdId
    const res = hiveId
      ? await supabase.from('hives').update(row).eq('hive_id', hiveId).select('hive_id').single()
      : await supabase.from('hives').insert({ ...row, user_id: session!.user.id, apiary_id: apiaryId }).select('hive_id').single()
    if (res.error) { fail(`لم يُحفظ. ${res.error.message}`); return }
    if (mode === 'add') setCreatedId(res.data.hive_id)

    const base = { user_id: session!.user.id, hive_id: res.data.hive_id, apiary_id: apiaryId || null }
    const rows = v.newQueen
      ? [{ ...base, expense_date: v.queenDate, category: 'queen', amount: Number(v.newQueen === 'bought' ? v.queenPrice || 0 : 0), notes: `تبديل ملكة — ${v.newQueen === 'bought' ? 'مشتراة' : 'تربية ذاتية'}` }]
      : withCosts ? FIRST_COSTS.filter(c => Number(costs[c])).map(c => ({ ...base, expense_date: todayISO(), category: c, amount: Number(costs[c]) })) : []
    if (rows.length) {
      const { error: err } = await supabase.from('hive_expenses').insert(rows)
      if (err) { fail(`حُفظت الخلية، لكن المصاريف لم تُحفظ. اضغط حفظ مرة أخرى. ${err.message}`); return }
    }
    router.back()
  }

  return (
    <FormScreen title={mode === 'add' ? 'خلية جديدة' : `تعديل خلية ${v.label}`} loading={loading} busy={busy} dirty={dirty} error={error} onSave={save}>
      {!failed && (
        <>
          <TextField label="رقم الخلية" hint="كما هو مكتوب على الصندوق" required error={gap} value={v.label} onChange={set('label')} placeholder="مثال: 33" />
          {mode === 'edit' && <OneField label="الحالة" required options={STATUS} value={v.status} onChange={set('status')} />}
          <OneField label="الأصل" required options={ORIGIN} value={v.origin} onChange={set('origin')} />
          {v.origin === 'split' && others.length > 0 && (
            <Field label="الخلية الأم" hint="الخلية التي انقسمت منها">
              <View style={s.grid}>
                {others.map(h => (
                  <Pressable key={h.hive_id} onPress={() => set('parent')(v.parent === h.hive_id ? null : h.hive_id)} accessibilityRole="button" accessibilityState={{ selected: v.parent === h.hive_id }}
                    style={[s.hive, v.parent === h.hive_id && { backgroundColor: kit.ink }]}>
                    <T w="bold" size={19} color={v.parent === h.hive_id ? '#fff' : kit.ink} lines={1}>{h.label}</T>
                  </Pressable>
                ))}
              </View>
            </Field>
          )}
          <DateField label="تاريخ تنصيب الملكة" value={v.queen} onChange={set('queen')} />
          {mode === 'edit' && (
            <>
              <OneField label="هل بدّلت الملكة؟" hint="اتركه فارغاً إذا لم تبدّلها" options={QUEEN} value={v.newQueen} onChange={set('newQueen')} />
              {v.newQueen && <DateField label="متى؟" required value={v.queenDate} onChange={set('queenDate')} />}
              {v.newQueen === 'bought' && <NumberField label="سعر الملكة" unit="ل.س" value={v.queenPrice} onChange={set('queenPrice')} />}
            </>
          )}
          {mode === 'add' && (withCosts
            ? FIRST_COSTS.map(c => <NumberField key={c} label={`تكلفة: ${CATEGORY[c]}`} unit="ل.س" value={costs[c] ?? ''} onChange={x => { setCosts(p => ({ ...p, [c]: x })); setDirty(true) }} />)
            : <Button label="إضافة التكاليف الأولى" icon="cash-outline" look="soft" small onPress={() => setWithCosts(true)} />)}
        </>
      )}
    </FormScreen>
  )
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  hive: { width: '22.6%', minHeight: 60, borderRadius: 18, backgroundColor: kit.card, alignItems: 'center', justifyContent: 'center', ...shadow },
})
