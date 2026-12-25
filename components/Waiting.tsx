import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { formatDateAr } from '../lib/dates'
import { loadHives, type Place } from '../lib/places'
import { analyse, openRecordings, type Recording, tidy } from '../lib/recordings'
import { kit } from '../lib/theme'
import { Card, k, T } from './kit'

/** Recordings still on the phone. With internet they are analysed by themselves; he only reviews them. */
export function Waiting({ places, only }: { places: Place[]; only?: string }) {
  const router = useRouter()
  const [list, setList] = useState<Recording[]>([])
  useFocusEffect(useCallback(() => {
    let here = true
    const show = async () => { const r = await openRecordings(); if (here) setList(r); return r }
    ;(async () => {
      for (const r of await show()) {
        if (r.review || !here) continue
        const hives = await loadHives(r.apiaryId)
        await analyse(r.id, hives.filter(h => h.status === 'active').map(h => h.label))
        await show()
      }
      await tidy()
    })().catch(() => {}) // no internet: they stay in the list and are tried again next time
    return () => { here = false }
  }, []))

  return (
    <>
      {list.filter(r => !only || r.apiaryId === only).map(r => (
        <Card key={r.id} onPress={() => router.push(`/(app)/recording/${r.id}` as any)} style={[k.row, { minHeight: 80, backgroundColor: kit.warnBg }]}>
          <Ionicons name={r.review ? 'checkmark-circle' : 'cloud-upload-outline'} size={32} color={kit.warn} />
          <View style={{ flex: 1 }}>
            <T w="bold" color={kit.warn}>{r.review ? 'فحص جاهز للمراجعة' : 'تسجيل محفوظ في الهاتف'}</T>
            <T size={16} color={kit.warn} lines={2}>{[r.hive ? `خلية ${r.hive.label}` : places.find(p => p.apiary_id === r.apiaryId)?.name, formatDateAr(r.date, 'dayMonth'), !r.review && 'ينتظر الإنترنت'].filter(Boolean).join(' · ')}</T>
          </View>
          <Ionicons name="chevron-back" size={24} color={kit.warn} />
        </Card>
      ))}
    </>
  )
}
