import { useState } from 'react'
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { supabase } from '../lib/supabase'
import { font, kit } from '../lib/theme'
import { Button, Hero, IconButton, k, T, Tip } from '../components/kit'

const input = { flex: 1, minHeight: 64, borderRadius: 18, borderWidth: 2, borderColor: '#D8D5C9', backgroundColor: kit.card, paddingHorizontal: 16, fontFamily: font.semi, fontSize: 18, color: kit.ink, textAlign: 'left', writingDirection: 'ltr' } as const

export default function SignIn() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [visible,  setVisible]  = useState(false)
  const [busy,     setBusy]     = useState(false)
  const [error,    setError]    = useState<string | null>(null)

  async function enter() {
    if (busy) return
    if (!email.trim() || !password) { setError('اكتب البريد وكلمة المرور.'); return }
    setBusy(true); setError(null)
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (e) setError(e.message === 'Invalid login credentials' ? 'البريد أو كلمة المرور غير صحيحة.' : e.name === 'AuthRetryableFetchError' ? 'لا يوجد اتصال الآن. تحقّق من الإنترنت.' : e.message)
    setBusy(false) // the start screen opens by itself, see app/_layout.tsx
  }

  return (
    <KeyboardAvoidingView style={k.screen} behavior="height">
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
        <Hero photo><View style={{ height: 60 }} /><T w="bold" size={44} color="#fff" style={{ lineHeight: 66 }}>المنحل</T><T size={19} color={kit.onDark}>أهلاً بك. سجّل الدخول لترى خلاياك.</T></Hero>
        <View style={[k.body, { gap: 20 }]}>
          {error && <Tip look="bad">{error}</Tip>}
          <View style={{ gap: 8 }}>
            <T w="bold">البريد الإلكتروني</T>
            <View style={k.row}><TextInput style={input} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" accessibilityLabel="البريد الإلكتروني" /></View>
          </View>
          <View style={{ gap: 8 }}>
            <T w="bold">كلمة المرور</T>
            <View style={k.row}>
              <TextInput style={input} value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" accessibilityLabel="كلمة المرور" onSubmitEditing={enter} />
              <IconButton icon={visible ? 'eye-off-outline' : 'eye-outline'} label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} onPress={() => setVisible(v => !v)} />
            </View>
          </View>
          <Button label={busy ? 'لحظة…' : 'دخول'} onPress={enter} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
