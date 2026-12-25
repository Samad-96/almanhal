import { useEffect, useState } from 'react'
import { Alert } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useAuth } from '../../contexts/AuthContext'
import { todayISO } from '../../lib/attention'
import { supabase } from '../../lib/supabase'
import { DateField, TextField } from '../../components/fields'
import { FormScreen } from '../../components/FormScreen'

/** A new task, or the task `taskId`. */
export default function TaskForm() {
  const router = useRouter()
  const { session } = useAuth()
  const { taskId, date } = useLocalSearchParams<{ taskId?: string; date?: string }>()
  const [v, setV] = useState({ title: '', due_date: date ?? todayISO(), notes: '' })
  const [loading, setLoading] = useState(!!taskId)
  const [failed,  setFailed]  = useState(false)
  const [busy,    setBusy]    = useState(false)
  const [dirty,   setDirty]   = useState(false)
  const [gap,     setGap]     = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  useEffect(() => {
    if (taskId) supabase.from('tasks').select('title, due_date, notes').eq('task_id', taskId).single().then(({ data, error: e }) => {
      if (e) { setError(`لا أستطيع التحميل الآن. ${e.message}`); setFailed(true) } else setV({ ...data, notes: data.notes ?? '' })
      setLoading(false)
    })
  }, [])
  const set = (key: keyof typeof v) => (x: string) => { setV(p => ({ ...p, [key]: x })); setDirty(true); setGap(false) }

  async function save() {
    if (failed) return
    if (!v.title.trim()) { setGap(true); setError('أكمل الحقول المحددة بالأحمر.'); return }
    setBusy(true); setError(null)
    const row = { title: v.title.trim(), due_date: v.due_date, notes: v.notes.trim() || null }
    const { error: e } = taskId ? await supabase.from('tasks').update(row).eq('task_id', taskId) : await supabase.from('tasks').insert({ ...row, user_id: session!.user.id })
    setBusy(false)
    if (e) setError(`لم يُحفظ. حاول مرة أخرى. ${e.message}`); else router.back()
  }
  const remove = () => Alert.alert('حذف المهمة؟', 'لا يمكن التراجع.', [
    { text: 'رجوع', style: 'cancel' },
    { text: 'نعم، احذف', style: 'destructive', onPress: async () => {
      const { error: e } = await supabase.from('tasks').delete().eq('task_id', taskId!)
      if (e) setError(`لم تُحذف. ${e.message}`); else router.back()
    } },
  ])
  return (
    <FormScreen title={taskId ? 'تعديل المهمة' : 'مهمة جديدة'} loading={loading} busy={busy} dirty={dirty} error={error} onSave={save} onDelete={taskId && !failed ? remove : undefined}>
      {!failed && (
        <>
          <TextField label="ماذا تريد أن تفعل؟" required error={gap} value={v.title} onChange={set('title')} placeholder="مثال: وضع شرائط الفاروا" />
          <DateField label="متى؟" required value={v.due_date} onChange={set('due_date')} />
          <TextField label="ملاحظات" long value={v.notes} onChange={set('notes')} />
        </>
      )}
    </FormScreen>
  )
}
