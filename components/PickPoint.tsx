import { useMemo, useState } from 'react'
import { Alert, Keyboard, Modal, ScrollView, TextInput, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Location from 'expo-location'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, kit } from '../lib/theme'
import { findVillage, type Village } from '../lib/villages'
import { BeeMap, type Point } from './BeeMap'
import { Button, Card, Hero, IconButton, k, T, Tip } from './kit'

export async function whereAmI(): Promise<Point | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync()
    if (status !== 'granted') { Alert.alert('لا أستطيع تحديد موقعك', 'اسمح للتطبيق بالوصول إلى الموقع من إعدادات الهاتف.'); return null }
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    return { lat: coords.latitude, lng: coords.longitude }
  } catch { Alert.alert('لم أجد موقعك', 'جرّب مرة أخرى في مكان مفتوح.'); return null }
}

/** Find the village by name or move the map under the pin, then confirm. */
export function PickPoint({ start, onPick, onClose }: { start: Point | null; onPick: (p: Point) => void; onClose: () => void }) {
  const bottom = useSafeAreaInsets().bottom
  const [at,     setAt]     = useState<Point | null>(start)
  const [center, setCenter] = useState<Point | null>(start)
  const [busy,   setBusy]   = useState(false)
  const [name,   setName]   = useState('')
  const [found,  setFound]  = useState<Village[] | null>(null)
  const [note,   setNote]   = useState<string | null>(null)
  const [seeking, setSeeking] = useState(false)
  async function search() {
    const q = name.trim()
    if (!q || seeking) return
    Keyboard.dismiss(); setSeeking(true); setNote(null); setFound(null)
    try {
      const list = await findVillage(q)
      if (list.length) setFound(list); else setNote('لم أجد هذا الاسم. جرّب قرية أو بلدة أخرى قريبة.')
    } catch { setNote('البحث يحتاج إلى إنترنت. جرّب مرة أخرى.') }
    setSeeking(false)
  }
  function choose(v: Village) { setAt({ lat: v.lat, lng: v.lng }); setCenter({ lat: v.lat, lng: v.lng }); setFound(null); setName(v.name) }
  const none = useMemo(() => [], [])
  async function here() { setBusy(true); const p = await whereAmI(); if (p) { setAt(p); setCenter(p) } setBusy(false) }
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={k.screen}>
        <Hero>
          <View style={k.row}>
            <View style={{ flex: 1 }}><T w="bold" size={24} color="#fff">أين المكان؟</T><T size={16} color={kit.onDark}>اكتب اسم قرية قريبة، أو حرّك الخريطة</T></View>
            <IconButton icon="close" label="إغلاق" dark onPress={onClose} />
          </View>
          <View style={k.row}>
            <TextInput value={name} onChangeText={t => { setName(t); setNote(null) }} onSubmitEditing={search} returnKeyType="search" placeholder="اسم قرية قريبة" placeholderTextColor="#6B6D65" accessibilityLabel="اسم قرية قريبة"
              style={{ flex: 1, minHeight: 60, borderRadius: 18, backgroundColor: kit.card, paddingHorizontal: 16, fontFamily: font.semi, fontSize: 18, color: kit.ink, textAlign: 'right' }} />
            <Button label={seeking ? 'أبحث…' : 'ابحث'} icon="search" small onPress={search} />
          </View>
        </Hero>
        <View style={{ flex: 1 }}>
          <BeeMap pins={none} at={at} onCenter={setCenter} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="location" size={56} color={kit.red} style={{ marginBottom: 50 }} />
          </View>
        </View>
        {(found || note) && (
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 330, flexGrow: 0 }} contentContainerStyle={{ padding: 16, paddingBottom: 0, gap: 10 }}>
            {note && <Tip>{note}</Tip>}
            {found && <T w="bold">أي واحدة؟</T>}
            {found?.map(v => (
              <Card key={v.id} onPress={() => choose(v)} style={[k.row, { minHeight: 72, borderRadius: 18 }]} label={`${v.name}، ${v.area}`}>
                <Ionicons name="location-outline" size={26} color={kit.ink} />
                <View style={{ flex: 1 }}><T w="bold" lines={1}>{v.name}</T><T size={16} color={kit.ink2} lines={2}>{v.area}</T></View>
              </Card>
            ))}
          </ScrollView>
        )}
        <View style={{ padding: 16, paddingBottom: 16 + bottom, gap: 10 }}>
          <Button label={busy ? 'أبحث عن موقعك…' : 'موقعي الآن'} icon="locate" look="soft" small onPress={() => { if (!busy) here() }} />
          {center && <Button label="هنا" icon="checkmark" onPress={() => onPick(center)} />}
        </View>
      </View>
    </Modal>
  )
}
