import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { days } from '../lib/arabic'
import { daysAgo, type Hive, reasons } from '../lib/attention'
import { hiveStatusCls, kit } from '../lib/theme'
import { HivePhoto } from './HivePhoto'
import { Button, Fact, IconButton, k, Sheet, T, Tip } from './kit'

const HEALTH: Record<number, string> = { 5: 'ممتازة', 4: 'جيدة', 3: 'وسط', 2: 'ضعيفة', 1: 'ضعيفة' }
const STORES: Record<string, string> = { full: 'ممتلئة', partial: 'متوسطة', low: 'منخفضة', empty: 'فارغة' }
const ago = (n: number) => (n <= 0 ? 'اليوم' : n === 1 ? 'أمس' : `قبل ${days(n)}`)

/** Slides up when a hive in the honeycomb is tapped. */
export function HiveCard({ hive, placeName, onClose, onStep, onDelete }: {
  hive: Hive | null; placeName: string; onClose: () => void; onStep: (n: 1 | -1) => void; onDelete: (h: Hive) => void
}) {
  const router = useRouter()
  if (!hive) return null
  const open = (path = '') => { onClose(); router.push(`/(app)/hive/${hive.hive_id}${path}` as any) }
  const why = reasons(hive), i = hive.last
  return (
    <Sheet open onClose={onClose}>
      <View style={k.row}>
        <IconButton icon="chevron-forward" label="الخلية السابقة" onPress={() => onStep(-1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T w="bold" size={38} lines={1} style={{ lineHeight: 50 }}>{hive.label}</T>
          <T size={16} color={kit.ink2} lines={1}>{placeName}</T>
        </View>
        <IconButton icon="chevron-back" label="الخلية التالية" onPress={() => onStep(1)} />
      </View>
      <HivePhoto hiveId={hive.hive_id} add />
      <Tip look={why.length ? 'bad' : hive.status === 'active' ? 'ok' : 'soft'}>
        {hive.status !== 'active' ? hiveStatusCls[hive.status]?.label ?? hive.status : why.join(' · ') || 'كل شيء جيد'}
      </Tip>
      {i && (
        <>
          <View style={k.row}><Fact label="آخر فحص" value={ago(daysAgo(i.check_date))} /><Fact label="الحالة" value={HEALTH[i.overall_health ?? 0] ?? '–'} /></View>
          <View style={k.row}><Fact label="براويز الحضنة" value={/^\d+$/.test(i.brood_pattern ?? '') ? i.brood_pattern! : '–'} /><Fact label="العسل" value={STORES[i.honey_stores ?? ''] ?? '–'} /></View>
        </>
      )}
      <View style={k.row}>
        <Button label="فحص بالصوت" icon="mic" style={{ flex: 1.3 }} onPress={() => { onClose(); router.push(`/(app)/apiary/${hive.apiary_id}/voice-inspection?hiveId=${hive.hive_id}&label=${encodeURIComponent(hive.label)}` as any) }} />
        <Button label="يدوي" icon="clipboard-outline" look="soft" style={{ flex: 1 }} onPress={() => open('/add-inspection')} />
      </View>
      <View style={k.row}>
        <Button label="السجل الكامل" look="dark" small style={{ flex: 1 }} onPress={() => open()} />
        <Button label="تعديل" look="soft" small style={{ flex: 1 }} onPress={() => open('/edit')} />
      </View>
      <View style={k.row}>
        <Button label="حذف" look="soft" small style={{ flex: 1 }} onPress={() => onDelete(hive)} />
        <Button label="إغلاق" look="soft" small style={{ flex: 1 }} onPress={onClose} />
      </View>
    </Sheet>
  )
}
