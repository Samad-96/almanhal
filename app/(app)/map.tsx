import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { hives as countHives } from '../../lib/arabic'
import { type Hive } from '../../lib/attention'
import { isCurrent, loadHives, loadPlaces, period, pickPlace, type Place, rememberPlace } from '../../lib/places'
import { kit } from '../../lib/theme'
import { BEE_RADIUS_KM, BeeMap } from '../../components/BeeMap'
import { BAR_SPACE, BottomBar } from '../../components/BottomBar'
import { Button, Card, Hero, IconButton, k, T, Tip } from '../../components/kit'
import { PlaceSheet } from '../../components/PlaceSheet'
import { LoadProblem } from '../../components/RecordList'

/** الخريطة: every place with a position, and how far the bees fly. */
export default function MapScreen() {
  const router = useRouter()
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [place,  setPlace]  = useState<Place | null>(null)
  const [hives,  setHives]  = useState<Hive[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [count,  setCount]  = useState<Record<string, number>>({})
  const [error,  setError]  = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)

  const load = useCallback(async () => {
    try {
      const all = await loadPlaces()
      const p = await pickPlace(all)
      setPlaces(all); setPlace(p); setHives(p ? await loadHives(p.apiary_id) : []); setError(null)
    } catch (e: any) { setError(e.message) }
  }, [])
  useFocusEffect(useCallback(() => { load() }, [load]))

  const pins = useMemo(() => (places ?? []).filter(p => p.gps_lat != null && p.gps_lng != null)
    .map(p => ({ id: p.apiary_id, name: p.name, lat: Number(p.gps_lat), lng: Number(p.gps_lng), now: isCurrent(p) })), [places])
  const missing = (places ?? []).filter(p => isCurrent(p) && (p.gps_lat == null || p.gps_lng == null))
  const open = places?.find(p => p.apiary_id === openId) ?? null

  function select(id: string | null) {
    setOpenId(id)
    if (id && count[id] === undefined) loadHives(id).then(h => setCount(c => ({ ...c, [id]: h.filter(x => x.status === 'active').length }))).catch(() => {})
  }

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <Hero><T w="bold" size={26} color="#fff">الخريطة</T><T size={16} color={kit.onDark}>الدائرة: حتى {BEE_RADIUS_KM} كم، حيث يطير النحل غالباً</T></Hero>
      {error ? <View style={k.body}><LoadProblem message={error} onRetry={load} /></View>
        : !places ? <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 60 }} />
        : (
          <View style={{ flex: 1, marginTop: -30, zIndex: -1 }}>
            <BeeMap pins={pins} selected={openId} onPin={select} />
            <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: BAR_SPACE + 24, gap: 10 }}>
              {open ? (
                <Card style={{ gap: 12 }}>
                  <View style={k.row}>
                    <View style={{ flex: 1 }}>
                      <T w="bold" size={21} lines={1}>{open.name}</T>
                      <T size={16} color={kit.ink2} lines={1}>{period(open)}{isCurrent(open) ? '' : ' · موسم سابق'}{count[open.apiary_id] !== undefined ? ` · ${countHives(count[open.apiary_id])}` : ''}</T>
                    </View>
                    <IconButton icon="close" label="إغلاق" onPress={() => setOpenId(null)} />
                  </View>
                  <View style={k.row}>
                    <Button label="فتح" icon="grid-outline" small style={{ flex: 1 }} onPress={() => router.push(`/(app)/apiary/${open.apiary_id}`)} />
                    <Button label="الطريق" icon="navigate-outline" look="soft" small style={{ flex: 1 }}
                      onPress={() => { const at = `${open.gps_lat},${open.gps_lng}`; Linking.openURL(`geo:${at}?q=${at}`).catch(() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${open.gps_lat}&mlon=${open.gps_lng}#map=14/${open.gps_lat}/${open.gps_lng}`)) }} />
                  </View>
                </Card>
              ) : missing.length > 0 ? (
                <Card style={{ gap: 12 }}>
                  <T w="bold" lines={2}>{missing[0].name} بلا موقع بعد</T>
                  <Button label="حدّد الموقع" icon="location" small onPress={() => router.push(`/(app)/apiary/${missing[0].apiary_id}/edit`)} />
                </Card>
              ) : pins.length === 0 ? <Tip>لا أماكن بعد. أضف أول مكان بزر +.</Tip> : null}
            </View>
          </View>
        )}
      <BottomBar tab="map" place={place} hives={hives} onChangePlace={() => setChoosing(true)} />
      <PlaceSheet open={choosing} onClose={() => setChoosing(false)} places={places ?? []} selected={place?.apiary_id}
        onSelect={async p => { await rememberPlace(p.apiary_id); load() }} />
    </View>
  )
}
