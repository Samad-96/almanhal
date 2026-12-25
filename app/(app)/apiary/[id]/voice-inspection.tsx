import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, AppState, BackHandler, Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { Audio } from 'expo-av'
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { todayISO } from '../../../../lib/attention'
import { addPart, discard } from '../../../../lib/recordings'
import { kit } from '../../../../lib/theme'
import { Button, Card, k, T, Tip } from '../../../../components/kit'
import { ScreenHead } from '../../../../components/RecordList'

/** After 10 minutes a piece is closed at the next pause in speech, one minute later at the latest. */
const PIECE = 600, PIECE_MAX = 660
const QUIET_DB = -38

// Speech needs little: about 2.4 MB per 10 minutes
const SPEECH: Audio.RecordingOptions = {
  isMeteringEnabled: true,
  android: { extension: '.m4a', outputFormat: Audio.AndroidOutputFormat.MPEG_4, audioEncoder: Audio.AndroidAudioEncoder.AAC, sampleRate: 16000, numberOfChannels: 1, bitRate: 32000 },
  ios: { extension: '.m4a', outputFormat: Audio.IOSOutputFormat.MPEG4AAC, audioQuality: Audio.IOSAudioQuality.MEDIUM, sampleRate: 16000, numberOfChannels: 1, bitRate: 32000, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: {},
}
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** Records one hive (hiveId, label) or a walk past all hives. The phone can stay in the pocket. */
export default function VoiceInspection() {
  const router = useRouter()
  const bottom = useSafeAreaInsets().bottom
  const { id, hiveId, label } = useLocalSearchParams<{ id: string; hiveId?: string; label?: string }>()
  const [phase,   setPhase]   = useState<'ready' | 'recording' | 'saving'>('ready')
  const [seconds, setSeconds] = useState(0)
  const [level,   setLevel]   = useState(0)
  const [left,    setLeft]    = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const rec    = useRef<Audio.Recording | null>(null)
  const base   = useRef({ id: '', apiaryId: id, date: '', hive: undefined as { id: string; label: string } | undefined })
  const before = useRef(0)      // seconds in finished pieces
  const now    = useRef(0)      // seconds in the current piece
  const pieces = useRef(0)
  const busy   = useRef(false)

  async function begin() {
    const r = new Audio.Recording()
    r.setOnRecordingStatusUpdate(st => {
      if (!st.isRecording || rec.current !== r) return
      now.current = Math.floor(st.durationMillis / 1000)
      setSeconds(before.current + now.current)
      setLevel(Math.max(0, Math.min(1, ((st.metering ?? -60) + 60) / 50)))
      if (now.current >= PIECE_MAX || (now.current >= PIECE && (st.metering ?? 0) < QUIET_DB)) nextPiece()
    })
    r.setProgressUpdateInterval(400)
    await r.prepareToRecordAsync(SPEECH)
    await r.startAsync()
    rec.current = r
    now.current = 0
  }

  /** Closes the current piece and keeps it on the phone. */
  async function finish(): Promise<void> {
    const r = rec.current
    if (!r) return
    rec.current = null
    const length = now.current
    before.current += length; now.current = 0
    try { await r.stopAndUnloadAsync() } catch { if (length < 1) return } // stopped before any sound was written
    const uri = r.getURI()
    if (uri) { await addPart(base.current, uri, length); pieces.current++ }
  }

  async function nextPiece() {
    if (busy.current) return
    busy.current = true
    try {
      await finish()
      await begin()
      Vibration.vibrate(120) // felt in the pocket: still recording
    } catch (e: any) {
      Vibration.vibrate([0, 500, 200, 500, 200, 500])
      setError(`توقف التسجيل. ما قلته حتى الآن محفوظ. ${e?.message ?? ''}`)
      deactivateKeepAwake('walk').catch(() => {}); setPhase('ready')
    } finally { busy.current = false }
  }

  async function start() {
    if (busy.current) return
    busy.current = true; setError(null)
    try {
      const { granted } = await Audio.requestPermissionsAsync()
      if (!granted) { Alert.alert('أحتاج إلى الميكروفون', 'اسمح للتطبيق باستعمال الميكروفون من إعدادات الهاتف.'); return }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true, staysActiveInBackground: true })
      if (!pieces.current) base.current = { id: String(Date.now()), apiaryId: id, date: todayISO(), hive: hiveId && label ? { id: hiveId, label } : undefined }
      await activateKeepAwakeAsync('walk')
      await begin()
      setLeft(false); setPhase('recording')
      Vibration.vibrate(200)
    } catch (e: any) {
      deactivateKeepAwake('walk').catch(() => {})
      setError(`لم يبدأ التسجيل. ${e?.message ?? ''}`)
    } finally { busy.current = false }
  }

  async function stop() {
    if (busy.current) return
    busy.current = true; setPhase('saving')
    try {
      await finish()
      Vibration.vibrate([0, 150, 100, 150])
      if (pieces.current) router.replace(`/(app)/recording/${base.current.id}` as any)
      else { setPhase('ready'); setError('التسجيل قصير جداً. جرّب مرة أخرى.') }
    } catch (e: any) { setPhase('ready'); setError(`لم يُحفظ آخر جزء. ${e?.message ?? ''}`) }
    finally { busy.current = false; deactivateKeepAwake('walk').catch(() => {}) }
  }

  const cancel = useCallback(() => {
    if (phase === 'saving') return true
    if (phase === 'ready' && !pieces.current) { router.back(); return true }
    Alert.alert('حذف التسجيل؟', 'كل ما قلته سيضيع.', [
      { text: 'أكمل التسجيل', style: 'cancel' },
      { text: 'نعم، احذف', style: 'destructive', onPress: async () => {
        if (busy.current) return
        busy.current = true
        const r = rec.current; rec.current = null
        await r?.stopAndUnloadAsync().catch(() => {})
        await discard(base.current.id)
        pieces.current = 0; deactivateKeepAwake('walk').catch(() => {})
        router.back()
      } },
    ])
    return true
  }, [phase, router])
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', cancel)
    return () => sub.remove()
  }, [cancel]))

  useEffect(() => {
    // Android mutes the microphone of an app that is not in front
    const sub = AppState.addEventListener('change', st => { if (st === 'background' && rec.current) setLeft(true) })
    return () => { sub.remove(); finish().catch(() => {}); deactivateKeepAwake('walk').catch(() => {}) }
  }, [])

  const title = label ? `خلية ${label}` : 'فحص كل الخلايا'

  if (phase !== 'ready') return (
    <View style={s.dark}>
      <StatusBar style="light" hidden />
      <View style={s.center}>
        <View style={s.meter}>
          <View style={[s.wave, { transform: [{ scale: 1 + level * 0.6 }] }]} />
          <Ionicons name="mic" size={64} color={kit.honey} />
        </View>
        <T w="bold" size={56} color="#fff" lines={1} style={{ lineHeight: 78 }}>{clock(seconds)}</T>
        <T size={18} color={kit.onDark} style={{ textAlign: 'center' }}>{phase === 'saving' ? 'أحفظ التسجيل…' : `${title} · ضع الهاتف في جيبك وتكلّم`}</T>
        {left && <Tip look="bad">خرجت من التطبيق أثناء التسجيل. ربما لم يُسمع جزء من كلامك.</Tip>}
      </View>
      {phase === 'recording' && (
        <View style={{ gap: 14, padding: 20, paddingBottom: 24 + bottom }}>
          <Pressable onLongPress={stop} delayLongPress={900} accessibilityRole="button" accessibilityLabel="إنهاء التسجيل، اضغط مطولاً" style={({ pressed }) => [s.stop, pressed && { backgroundColor: kit.red }]}>
            <Ionicons name="stop" size={34} color="#fff" />
            <T w="bold" size={22} color="#fff">اضغط مطولاً للإنهاء</T>
          </Pressable>
          <Pressable onLongPress={cancel} delayLongPress={900} accessibilityRole="button" accessibilityLabel="حذف التسجيل، اضغط مطولاً" style={s.cancel}><T size={16} color={kit.onDark}>حذف (اضغط مطولاً)</T></Pressable>
        </View>
      )}
    </View>
  )

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title={title} sub="بالصوت" />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 30 + bottom }]}>
        {error && <Tip look="bad">{error}</Tip>}
        <Button label={pieces.current ? 'أكمل التسجيل' : 'ابدأ التسجيل'} icon="mic" onPress={start} style={{ minHeight: 110 }} />
        {pieces.current > 0 && <Button label="راجع ما سُجّل" look="soft" small onPress={() => router.replace(`/(app)/recording/${base.current.id}` as any)} />}
        <Card style={{ gap: 6 }}>
          <T w="bold" size={20}>{label ? 'مثلاً' : 'قل رقم الخلية أولاً'}</T>
          <T color={kit.ink2}>{label ? '«جيدة، شفت الملكة، تسع براويز حضنة، العسل متوسط»' : '«خلية 33، جيدة، شفت الملكة، تسع براويز حضنة. خلية 7، ضعيفة…»'}</T>
        </Card>
        {!label && (
          <Card style={{ gap: 6 }}>
            <T w="bold" size={20}>عند نهاية كل صف</T>
            <T color={kit.ink2}>قل «صف جديد إلى الأعلى» أو «صف جديد إلى الأسفل»، فأرسم الخلايا كما تقف.</T>
          </Card>
        )}
        <Tip>يعمل بدون إنترنت. لا تطفئ الشاشة بزر الطاقة: الشاشة تبقى سوداء وحدها.</Tip>
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  dark:   { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  meter:  { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
  wave:   { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(245,158,11,0.22)' },
  stop:   { minHeight: 110, borderRadius: 28, backgroundColor: '#3A3D36', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 12 },
  cancel: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
})
