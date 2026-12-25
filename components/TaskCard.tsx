import { Alert, Pressable, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { todayISO } from '../lib/attention'
import { formatDateAr } from '../lib/dates'
import { setDone, type Task } from '../lib/tasks'
import { kit } from '../lib/theme'
import { Card, k, T } from './kit'

export function TaskCard({ task, onChange }: { task: Task; onChange: () => void }) {
  const router = useRouter()
  const done = !!task.done_at, late = !done && task.due_date < todayISO()
  return (
    <Card onPress={() => router.push(`/(app)/task?taskId=${task.task_id}` as any)} label={`مهمة: ${task.title}`} style={[k.row, { minHeight: 80 }]}>
      <Pressable onPress={() => setDone(task.task_id, !done).then(onChange).catch(e => Alert.alert('لم يُحفظ', e.message))}
        accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel="تمّت" style={[k.icon, done && { backgroundColor: kit.okBg }]}>
        <Ionicons name={done ? 'checkmark' : 'ellipse-outline'} size={30} color={done ? kit.ok : kit.ink} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <T w="bold" lines={2} style={done && { textDecorationLine: 'line-through' }}>{task.title}</T>
        <T size={16} color={late ? kit.bad : kit.ink2}>{[late && 'متأخرة', formatDateAr(task.due_date, 'dayMonth'), task.hives && `خلية ${task.hives.label}`].filter(Boolean).join(' · ')}</T>
      </View>
      <Ionicons name="chevron-back" size={22} color={kit.ink2} />
    </Card>
  )
}
