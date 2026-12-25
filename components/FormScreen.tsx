import { ReactNode, useCallback } from 'react'
import { ActivityIndicator, Alert, BackHandler, KeyboardAvoidingView, ScrollView, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { kit } from '../lib/theme'
import { Button, Hero, IconButton, k, T, Tip } from './kit'

/** Frame of every form: title, fields, save, and a question before entries are lost. */
export function FormScreen({ title, sub, loading, busy, dirty, error, save = 'حفظ', onSave, onDelete, children }: {
  title: string; sub?: string; loading?: boolean; busy?: boolean; dirty?: boolean; error?: string | null
  save?: string; onSave: () => void; onDelete?: () => void; children: ReactNode
}) {
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const close = useCallback(() => {
    if (busy) return true
    if (!dirty) { router.back(); return true }
    Alert.alert('إغلاق دون حفظ؟', 'ما كتبته سيضيع.', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'نعم، أغلق', style: 'destructive', onPress: () => router.back() },
    ])
    return true
  }, [dirty, busy, router])
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', close)
    return () => sub.remove()
  }, [close]))

  return (
    <KeyboardAvoidingView style={k.screen} behavior="height">
      <StatusBar style="light" />
      <Hero>
        <View style={k.row}>
          <View style={{ flex: 1 }}>
            <T w="bold" size={26} color="#fff" lines={1}>{title}</T>
            {sub ? <T size={17} color={kit.onDark} lines={1}>{sub}</T> : null}
          </View>
          <IconButton icon="close" label="إغلاق" dark onPress={close} />
        </View>
      </Hero>
      {loading
        ? <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 60 }} />
        : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: 32 + bottom }}>
            {children}
            {error && <Tip look="bad">{error}</Tip>}
            <Button label={busy ? 'لحظة…' : save} onPress={() => { if (!busy) onSave() }} />
            {onDelete && <Button label="حذف" icon="trash-outline" look="danger" small onPress={() => { if (!busy) onDelete() }} />}
          </ScrollView>
        )}
    </KeyboardAvoidingView>
  )
}
