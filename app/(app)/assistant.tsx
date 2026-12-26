import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, Vibration, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { Audio } from 'expo-av'
import * as FileSystem from 'expo-file-system/legacy'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { chat, confirm, type Proposal, reject } from '../../lib/assistant'
import { SPEECH } from '../../lib/speech'
import { supabase } from '../../lib/supabase'
import { font, kit } from '../../lib/theme'
import { Button, Card, Chip, IconButton, k, T, Tip } from '../../components/kit'
import { ScreenHead } from '../../components/RecordList'

type Line = { id: string; role: 'user' | 'assistant'; content: string }
const IDEAS = ['ماذا أفعل اليوم؟', 'أي خلية ضعيفة؟', 'ذكّرني بفحص بعد أسبوع']
const MAX_SECONDS = 120

/** رفيق: talk or write. He prepares records; only the save button saves them. */
export default function Assistant() {
  const bottom = useSafeAreaInsets().bottom
  const [lines,  setLines]  = useState<Line[] | null>(null)
  const [cards,  setCards]  = useState<Proposal[]>([])
  const [text,   setText]   = useState('')
  const [busy,   setBusy]   = useState(false)
  const [talking, setTalking] = useState(false)
  const [error,  setError]  = useState<string | null>(null)
  const list = useRef<ScrollView>(null)
  const rec  = useRef<Audio.Recording | null>(null)
  const lock = useRef(false)

  const openCards = () => supabase.from('assistant_proposals').select('proposal_id, kind, summary').eq('status', 'pending').order('created_at')

  useEffect(() => {
    (async () => {
      const [m, p] = await Promise.all([
        supabase.from('assistant_messages').select('message_id, role, content').order('created_at', { ascending: false }).limit(40),
        openCards(),
      ])
      if (m.error) setError(m.error.message)
      setLines((m.data ?? []).reverse().map(x => ({ id: x.message_id, role: x.role, content: x.content })))
      setCards(p.data ?? [])
    })()
    return () => { rec.current?.stopAndUnloadAsync().catch(() => {}) }
  }, [])

  const add = (role: Line['role'], content: string) => setLines(l => [...(l ?? []), { id: `${Date.now()}${Math.random()}`, role, content }])

  async function send(m: { text: string } | { audio: string }) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(null)
    if ('text' in m) { add('user', m.text); setText('') }
    try {
      const a = await chat(m)
      if (a.heard) add('user', a.heard)
      add('assistant', a.reply)
      setCards(c => [...c.filter(x => !a.proposals.some(n => n.proposal_id === x.proposal_id)), ...a.proposals])
    } catch (e: any) { setError(e.message); if ('text' in m) { setText(m.text); setLines(l => (l ?? []).slice(0, -1)) } }
    const now = await openCards() // he may have changed a card, even if his answer got lost
    if (now.data) setCards(now.data)
    lock.current = false; setBusy(false)
  }

  async function talk() {
    if (lock.current) return
    lock.current = true
    try {
      if (!(await Audio.requestPermissionsAsync()).granted) { Alert.alert('أحتاج إلى الميكروفون', 'اسمح للتطبيق باستعمال الميكروفون من إعدادات الهاتف.'); return }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true })
      const r = new Audio.Recording()
      r.setOnRecordingStatusUpdate(st => { if (st.isRecording && st.durationMillis > MAX_SECONDS * 1000) finish() })
      await r.prepareToRecordAsync(SPEECH); await r.startAsync()
      rec.current = r; setTalking(true); Vibration.vibrate(100)
    } catch (e: any) { setError(e.message) } finally { lock.current = false }
  }
  async function finish(drop = false) {
    const r = rec.current
    if (!r) return
    rec.current = null; setTalking(false)
    try {
      await r.stopAndUnloadAsync()
      const uri = r.getURI()!
      const audio = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })
      await FileSystem.deleteAsync(uri, { idempotent: true })
      if (!drop) await send({ audio })
    } catch { if (!drop) setError('التسجيل قصير جداً. جرّب مرة أخرى.') }
  }

  async function decide(p: Proposal, save: boolean) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(null)
    try {
      await (save ? confirm : reject)(p.proposal_id)
      setCards(c => c.filter(x => x !== p))
      if (save) add('assistant', `حُفظ: ${p.summary}`)
    } catch (e: any) { setError(e.message) }
    lock.current = false; setBusy(false)
  }

  return (
    <KeyboardAvoidingView style={k.screen} behavior="height">
      <StatusBar style="light" />
      <ScreenHead title="رفيق" sub="اسأل أو قل ما فعلته" />
      <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={k.body} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}>
        {!lines && <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 40 }} />}
        {lines?.length === 0 && <Tip>أهلاً! أعرف خلاياك وأماكنك. أجهّز لك السجلات، ولا أحفظ شيئاً قبل موافقتك.</Tip>}
        {lines?.map(l => (
          <View key={l.id} style={[s.bubble, l.role === 'user' ? s.mine : s.his]}><T color={l.role === 'user' ? '#fff' : kit.ink}>{l.content}</T></View>
        ))}
        {cards.map(p => (
          <Card key={p.proposal_id} style={{ gap: 12, borderWidth: 2, borderColor: kit.honey }}>
            <T size={16} color={kit.ink2}>لم يُحفظ بعد</T>
            <T w="bold" size={19}>{p.summary}</T>
            <View style={k.row}>
              <Button label="احفظ" icon="checkmark" small style={{ flex: 1 }} onPress={() => decide(p, true)} />
              <Button label="لا تحفظ" look="soft" small style={{ flex: 1 }} onPress={() => decide(p, false)} />
            </View>
          </Card>
        ))}
        {busy && <View style={[s.bubble, s.his, k.row]}><ActivityIndicator color={kit.honey} /><T color={kit.ink2}>لحظة…</T></View>}
        {error && <Tip look="bad">{error}</Tip>}
        {lines?.length === 0 && !busy && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{IDEAS.map(i => <Chip key={i} label={i} onPress={() => send({ text: i })} />)}</View>}
      </ScrollView>
      <View style={[s.bar, { paddingBottom: 12 + bottom }]}>
        {talking ? (
          <View style={k.row}>
            <Button label="أرسل" icon="send" style={{ flex: 1 }} onPress={() => finish()} />
            <IconButton icon="trash-outline" label="إلغاء التسجيل" onPress={() => finish(true)} />
          </View>
        ) : (
          <>
            <Button label="تكلّم" icon="mic" onPress={() => { if (!busy) talk() }} />
            <View style={k.row}>
              <TextInput value={text} onChangeText={setText} placeholder="أو اكتب هنا" placeholderTextColor="#6B6D65" accessibilityLabel="رسالة" multiline maxLength={4000} style={s.input} />
              {!!text.trim() && <IconButton icon="send" label="أرسل" onPress={() => send({ text: text.trim() })} />}
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  bubble: { maxWidth: '88%', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12 },
  mine:   { alignSelf: 'flex-start', backgroundColor: kit.ink },
  his:    { alignSelf: 'flex-end', backgroundColor: kit.card },
  bar:    { padding: 12, gap: 10, backgroundColor: kit.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, elevation: 12 },
  input:  { flex: 1, minHeight: 56, maxHeight: 130, borderRadius: 18, backgroundColor: kit.alt, paddingHorizontal: 16, paddingVertical: 12, fontFamily: font.medium, fontSize: 18, color: kit.ink, textAlign: 'right' },
})
