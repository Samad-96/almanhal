import { useEffect, useState } from 'react'
import { Alert, Image, Pressable } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { getPhoto, removePhoto, setPhoto } from '../lib/photos'
import { Button, k } from './kit'

/** The hive's photo. `add` also offers to take the first one. */
export function HivePhoto({ hiveId, add }: { hiveId: string; add?: boolean }) {
  const [uri, setUri] = useState<string | null>(null)
  useEffect(() => { let on = true; setUri(null); getPhoto(hiveId).then(u => { if (on) setUri(u) }).catch(() => {}); return () => { on = false } }, [hiveId])

  async function take() {
    try {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync()
      if (!granted) { Alert.alert('أحتاج إلى الكاميرا', 'اسمح للتطبيق باستعمال الكاميرا من إعدادات الهاتف.'); return }
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 })
      if (!r.canceled) setUri(await setPhoto(hiveId, r.assets[0].uri))
    } catch (e: any) { Alert.alert('لم تُحفظ الصورة', e.message) }
  }
  const ask = () => Alert.alert('صورة الخلية', undefined, [
    { text: 'صورة جديدة بدلاً منها', onPress: take },
    { text: 'حذف الصورة', style: 'destructive', onPress: () => removePhoto(hiveId).then(() => setUri(null)) },
    { text: 'رجوع', style: 'cancel' },
  ])
  if (uri) return (
    <Pressable onPress={ask} accessibilityRole="button" accessibilityLabel="صورة الخلية، تغيير أو حذف" style={({ pressed }) => pressed && k.pressed}>
      <Image source={{ uri }} style={{ width: '100%', height: 190, borderRadius: 24 }} resizeMode="cover" onError={() => setUri(null)} />
    </Pressable>
  )
  return add ? <Button label="صورة للخلية" icon="camera-outline" look="soft" small onPress={take} /> : null
}
