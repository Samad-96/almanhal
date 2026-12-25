// One photo per hive, kept on this phone only.
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system/legacy'

const key = (hiveId: string) => `@almanhal_photo_${hiveId}`

export async function getPhoto(hiveId: string): Promise<string | null> {
  const name = await AsyncStorage.getItem(key(hiveId))
  return name ? `${FileSystem.documentDirectory}${name}` : null
}
export async function setPhoto(hiveId: string, tempUri: string): Promise<string> {
  const old = await getPhoto(hiveId)
  const name = `hive_${hiveId}_${Date.now()}.jpg`
  await FileSystem.copyAsync({ from: tempUri, to: `${FileSystem.documentDirectory}${name}` })
  await AsyncStorage.setItem(key(hiveId), name)
  if (old) await FileSystem.deleteAsync(old, { idempotent: true }).catch(() => {})
  return `${FileSystem.documentDirectory}${name}`
}
export async function removePhoto(hiveId: string): Promise<void> {
  const old = await getPhoto(hiveId)
  await AsyncStorage.removeItem(key(hiveId))
  if (old) await FileSystem.deleteAsync(old, { idempotent: true }).catch(() => {})
}
