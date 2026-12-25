import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { isCurrent, period, type Place } from '../lib/places'
import { formatDateAr } from '../lib/dates'
import { kit } from '../lib/theme'
import { Button, Card, k, Sheet, T } from './kit'

/** Choose another place or season. The same place can appear with different months. */
export function PlaceSheet({ open, onClose, places, selected, onSelect }: {
  open: boolean; onClose: () => void; places: Place[]; selected?: string; onSelect: (p: Place) => void
}) {
  const router = useRouter()
  return (
    <Sheet open={open} onClose={onClose} title="أي مكان؟">
      {places.map(p => (
        <Card key={p.apiary_id} onPress={() => { onClose(); onSelect(p) }} style={[k.row, { minHeight: 76 }]} label={`${p.name} ${period(p)}`}>
          <View style={[k.icon, { backgroundColor: isCurrent(p) ? kit.okBg : kit.alt }]}><Ionicons name="grid-outline" size={24} color={kit.ink} /></View>
          <View style={{ flex: 1 }}>
            <T w="bold" lines={1}>{p.name}</T>
            <T size={16} color={kit.ink2}>{period(p)}{isCurrent(p) ? ' · الآن' : ` – ${formatDateAr(p.season_end!, 'monthYear')}`}</T>
          </View>
          {p.apiary_id === selected && <Ionicons name="checkmark" size={28} color={kit.green} />}
        </Card>
      ))}
      <Button label="مكان جديد" icon="add" look="soft" small onPress={() => { onClose(); router.push('/(app)/apiary/add') }} />
    </Sheet>
  )
}
