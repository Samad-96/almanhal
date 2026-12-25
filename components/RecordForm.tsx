import { useEffect, useState } from 'react'
import { Alert } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { todayISO } from '../lib/attention'
import { emptyValues, type FieldSpec, type Kind, missing, spec, toRow, toValues, UNIT, unitFor, UNITS_OF, type Values } from '../lib/records'
import { supabase } from '../lib/supabase'
import { DateField, Field, ManyField, NumberField, OneField, TextField } from './fields'
import { FormScreen } from './FormScreen'
import { Tip } from './kit'

export function RecordField({ f, values, onChange, error }: { f: FieldSpec; values: Values; onChange: (v: any) => void; error?: boolean }) {
  const base = { label: f.label, required: 'required' in f && f.required, error }
  const v = values[f.k]
  switch (f.type) {
    case 'date':   return <DateField   {...base} value={v as string} onChange={onChange} />
    case 'number': return <NumberField {...base} value={v as string} onChange={onChange} unit={f.unit} decimals={f.decimals} />
    case 'one':    return <OneField    {...base} options={f.options} value={v as string | null} onChange={onChange} />
    case 'flags':  return <ManyField   {...base} options={f.options} value={v as string[]} onChange={onChange} />
    case 'sum': {
      const n = Number(values[f.of[0]]) * Number(values[f.of[1]])
      return <Field label={f.label}><Tip>{n > 0 ? `${n.toLocaleString('en-US')} ${f.unit}` : 'تُحسب وحدها'}</Tip></Field>
    }
    case 'quantity': {
      const unit = unitFor(values.category, values.unit)
      return unit ? <NumberField {...base} value={v as string} onChange={onChange} unit={UNIT[unit]} decimals={unit === 'kg' || unit === 'liter'} /> : null
    }
    case 'unit': {
      const units = UNITS_OF[String(values.category)] ?? []
      return units.length > 1 && Number(values.quantity) > 0
        ? <OneField {...base} required options={units.map(u => ({ value: u, label: UNIT[u] }))} value={unitFor(values.category, v)} onChange={onChange} /> : null
    }
    case 'each': {
      const n = Number(values.quantity), unit = unitFor(values.category, values.unit)
      return unit && n > 0 && n !== 1 && Number(values.amount) > 0
        ? <Tip>{`سعر ال${UNIT[unit]}: ${Math.round(Number(values.amount) / n).toLocaleString('en-US')} ل.س`}</Tip> : null
    }
    default:       return <TextField   {...base} value={v as string} onChange={onChange} long={f.type === 'long'} phone={f.type === 'phone'} placeholder={f.placeholder} />
  }
}

/** Add or edit one record. Editing is decided by the record's id in the address. */
export function RecordForm({ kind }: { kind: Kind }) {
  const s = spec(kind)
  const router = useRouter()
  const { session } = useAuth()
  const params = useLocalSearchParams<Record<string, string>>()
  const ownerId = params.id, recordId = params[s.param]

  const [values,   setValues]   = useState<Values>(() => emptyValues(s, todayISO()))
  const [apiaryId, setApiaryId] = useState<string | null>(null)
  const [sub,      setSub]      = useState('')
  const [hidden,   setHidden]   = useState<string | null>(null)
  const [loading,  setLoading]  = useState(true)
  const [failed,   setFailed]   = useState(false)
  const [busy,     setBusy]     = useState(false)
  const [dirty,    setDirty]    = useState(false)
  const [errors,   setErrors]   = useState<string[]>([])
  const [error,    setError]    = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      // The hive's current place is stored with the record, so history stays right after a move
      const owner = s.owner === 'hive'
        ? await supabase.from('hives').select('label, apiary_id, apiaries!apiary_id(name)').eq('hive_id', ownerId).single()
        : await supabase.from('apiaries').select('name').eq('apiary_id', ownerId).single()
      const record = recordId ? await supabase.from(s.table).select('*').eq(s.pk, recordId).single() : null
      if (s.optionalColumn && (await supabase.from(s.table).select(s.optionalColumn).limit(1)).error) setHidden(s.optionalColumn)
      const err = owner.error ?? record?.error
      if (err) { setError(`لا أستطيع التحميل الآن. ${err.message}`); setFailed(true) }
      else {
        const o = owner.data as any
        setApiaryId(s.owner === 'hive' ? o.apiary_id : ownerId)
        setSub(s.owner === 'hive' ? [`خلية ${o.label}`, o.apiaries?.name].filter(Boolean).join(' · ') : o.name)
        if (record) setValues(toValues(s, record.data))
      }
      setLoading(false)
    })()
  }, [])

  const set = (key: string) => (v: any) => {
    setValues(p => ({ ...p, [key]: v })); setDirty(true); setErrors(e => e.filter(x => x !== key))
  }

  async function save() {
    if (failed) return
    const gaps = missing(s, values)
    setErrors(gaps)
    if (gaps.length) { setError('أكمل الحقول المحددة بالأحمر.'); return }
    setBusy(true); setError(null)
    const row = toRow(s, values)
    if (hidden) for (const f of s.fields) if ((f.needs ?? f.k) === hidden) delete row[f.k]
    const { error: err } = recordId
      ? await supabase.from(s.table).update(row).eq(s.pk, recordId)
      : await supabase.from(s.table).insert({ ...row, user_id: session!.user.id, apiary_id: apiaryId, ...(s.owner === 'hive' && { hive_id: ownerId }) })
    setBusy(false)
    if (err) { setError(`لم يُحفظ. ما كتبته ما زال هنا، حاول مرة أخرى. ${err.message}`); return }
    router.back()
  }

  function remove() {
    Alert.alert('حذف نهائي؟', 'سيُحذف هذا السجل ولا يمكن التراجع.', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'نعم، احذف', style: 'destructive', onPress: async () => {
        setBusy(true)
        const { error: err } = await supabase.from(s.table).delete().eq(s.pk, recordId)
        setBusy(false)
        if (err) setError(`لم يُحذف. ${err.message}`)
        else router.back()
      } },
    ])
  }

  return (
    <FormScreen title={recordId ? `تعديل: ${s.title}` : s.title} sub={sub} loading={loading} busy={busy} dirty={dirty} error={error} onSave={save} onDelete={recordId && !failed ? remove : undefined}>
      {!failed && s.fields.filter(f => (f.needs ?? f.k) !== hidden).map(f => <RecordField key={f.k} f={f} values={values} onChange={set(f.k)} error={errors.includes(f.k)} />)}
    </FormScreen>
  )
}
