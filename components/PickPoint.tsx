import { useMemo, useState } from 'react'
import { Alert, Modal, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Location from 'expo-location'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { kit } from '../lib/theme'
import { BeeMap, type Point } from './BeeMap'
import { Button, Hero, IconButton, k, T } from './kit'

export async function whereAmI(): Promise<Point | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync()
    if (status !== 'granted') { Alert.alert('لا أستطيع تحديد موقعك', 'اسمح للتطبيق بالوصول إلى الموقع من إعدادات الهاتف.'); return null }
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    return { lat: coords.latitude, lng: coords.longitude }
  } catch { Alert.alert('لم أجد موقعك', 'جرّب مرة أخرى في مكان مفتوح.'); return null }
}

/** Move the map under the pin, then confirm. */
export function PickPoint({ start, onPick, onClose }: { start: Point | null; onPick: (p: Point) => void; onClose: () => void }) {
  const bottom = useSafeAreaInsets().bottom
  const [at,     setAt]     = useState<Point | null>(start)
  const [center, setCenter] = useState<Point | null>(start)
  const [busy,   setBusy]   = useState(false)
  const none = useMemo(() => [], [])
  async function here() { setBusy(true); const p = await whereAmI(); if (p) { setAt(p); setCenter(p) } setBusy(false) }
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={k.screen}>
        <Hero>
          <View style={k.row}>
            <View style={{ flex: 1 }}><T w="bold" size={24} color="#fff">أين المكان؟</T><T size={16} color={kit.onDark}>حرّك الخريطة حتى يصير الدبوس فوقه</T></View>
            <IconButton icon="close" label="إغلاق" dark onPress={onClose} />
          </View>
        </Hero>
        <View style={{ flex: 1 }}>
          <BeeMap pins={none} at={at} onCenter={setCenter} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="location" size={56} color={kit.red} style={{ marginBottom: 50 }} />
          </View>
        </View>
        <View style={{ padding: 16, paddingBottom: 16 + bottom, gap: 10 }}>
          <Button label={busy ? 'أبحث عن موقعك…' : 'موقعي الآن'} icon="locate" look="soft" small onPress={() => { if (!busy) here() }} />
          {center && <Button label="هنا" icon="checkmark" onPress={() => onPick(center)} />}
        </View>
      </View>
    </Modal>
  )
}
