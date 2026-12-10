import { useState, useRef, useEffect } from 'react'
import {
  View, Text, Pressable, ScrollView,
  StyleSheet, ActivityIndicator, Alert,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Audio } from 'expo-av'
import * as FileSystem from 'expo-file-system/legacy'
import { colors, fontSizes } from '../../lib/theme'

// ─── Types ────────────────────────────────────────────────────────────────────

type ScreenState = 'idle' | 'recording' | 'stopped' | 'sending' | 'done'

interface HiveResult {
  label:               string
  inspection_type:     'full' | 'quick'
  overall_health:      number | null
  queen_seen:          boolean | null
  brood_pattern:       string | null
  honey_stores:        string | null
  population_strength: string | null
  varroa_count:        number | null
  weight:              string | null
  notes:               string | null
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? ''
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const GEMINI_MODEL = 'gemini-2.5-flash'
const GEMINI_URL = `${GEMINI_BASE}/models/${GEMINI_MODEL}:generateContent?key=${API_KEY}`
const GEMINI_LIST_URL = `${GEMINI_BASE}/models?key=${API_KEY}`

const PROMPT = `أنت مساعد متخصص في تسجيل فحوصات خلايا النحل باللهجة السورية والعربية الفصحى.
استخرج من هذا التسجيل الصوتي البيانات المنظمة لكل خلية نحل مذكورة.

لكل خلية استخرج:
- label: رقم أو اسم الخلية كما ذُكر
- inspection_type: "full" إذا فُتحت الخلية وفُحصت من الداخل، "quick" للفحص السريع من الخارج فقط
- overall_health: رقم 1-5 (1=سيئة جداً، 2=سيئة، 3=متوسطة، 4=جيدة، 5=ممتازة) أو null
- queen_seen: true إذا رُئيت الملكة، false إذا لم تُرَ، null إذا لم يُذكر
- brood_pattern: "good" / "fair" / "poor" / null
- honey_stores: "full" / "partial" / "low" / "empty" / null
- population_strength: "strong" / "medium" / "weak" / null
- varroa_count: رقم إذا ذُكر، null إذا لم يُذكر
- weight: "heavy" / "normal" / "light" / null (للفحوصات السريعة)
- notes: أي ملاحظات إضافية بالعربية، null إذا لا يوجد

قواعد التفسير:
ممتازة/خمسة/٥ → 5 | جيدة/أربعة/٤ → 4 | متوسطة/ثلاثة/٣ → 3 | سيئة/اثنين/٢ → 2 | سيئة جداً/واحد/١ → 1
ثقيلة/تقيلة → heavy | خفيفة → light | عادية → normal
الملكة موجودة/شفت الملكة/في ملكة → queen_seen: true
ما في ملكة/الملكة غايبة/ما شفت الملكة → queen_seen: false
قوية/نشيطة → strong | ضعيفة/خامدة → weak

أرجع JSON array فقط بدون أي نص إضافي قبله أو بعده.
مثال: [{"label":"32","inspection_type":"full","overall_health":4,"queen_seen":true,"brood_pattern":"good","honey_stores":"partial","population_strength":"strong","varroa_count":null,"weight":null,"notes":null}]
إذا لم تُذكر أي خلية أرجع: []`

const HEALTH: Record<number, { label: string; color: string }> = {
  1: { label: 'سيئة جداً', color: colors.red[600]   },
  2: { label: 'سيئة',     color: colors.red[500]   },
  3: { label: 'متوسطة',   color: colors.amber[500] },
  4: { label: 'جيدة',     color: colors.green[600] },
  5: { label: 'ممتازة',   color: colors.green[700] },
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtTime(secs: number) {
  const m = String(Math.floor(secs / 60)).padStart(2, '0')
  const s = String(secs % 60).padStart(2, '0')
  return `${m}:${s}`
}

function extractJSON(text: string): HiveResult[] | null {
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) return null
  try { return JSON.parse(match[0]) } catch { return null }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function VoiceTestA() {
  const router = useRouter()

  const [screen,   setScreen]   = useState<ScreenState>('idle')
  const [elapsed,  setElapsed]  = useState(0)
  const [fileSize, setFileSize] = useState<string | null>(null)
  const [results,  setResults]  = useState<HiveResult[]>([])
  const [rawText,  setRawText]  = useState<string | null>(null)
  const [error,    setError]    = useState<string | null>(null)

  const [modelList, setModelList] = useState<string | null>(null)

  const recRef   = useRef<Audio.Recording | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const uriRef   = useRef<string | null>(null)

  useEffect(() => () => {
    timerRef.current && clearInterval(timerRef.current)
    recRef.current?.stopAndUnloadAsync().catch(() => {})
  }, [])

  // ── List available models (debug) ─────────────────────────────────────────

  async function listModels() {
    setModelList('جارٍ التحميل...')
    try {
      const res  = await fetch(GEMINI_LIST_URL)
      const json = await res.json()
      if (!res.ok) { setModelList(`Error ${res.status}: ${JSON.stringify(json)}`); return }
      const names: string[] = (json.models ?? [])
        .filter((m: any) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m: any) => m.name)
      setModelList(names.join('\n') || 'No models found')
    } catch (e: any) {
      setModelList(`Error: ${e.message}`)
    }
  }

  // ── Start ──────────────────────────────────────────────────────────────────

  async function startRecording() {
    setError(null); setResults([]); setRawText(null); setFileSize(null)

    const { granted } = await Audio.requestPermissionsAsync()
    if (!granted) {
      Alert.alert('الإذن مطلوب', 'يرجى منح إذن الميكروفون من إعدادات الهاتف')
      return
    }

    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true })

    const rec = new Audio.Recording()
    await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY)
    await rec.startAsync()
    recRef.current = rec

    setElapsed(0)
    setScreen('recording')
    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
  }

  // ── Stop ───────────────────────────────────────────────────────────────────

  async function stopRecording() {
    if (!recRef.current) return
    timerRef.current && clearInterval(timerRef.current)

    try {
      await recRef.current.stopAndUnloadAsync()
    } catch {
      // already unloaded — ignore
    }

    const uri = recRef.current.getURI() ?? null
    recRef.current = null
    uriRef.current = uri

    if (uri) {
      const info = await FileSystem.getInfoAsync(uri)
      if (info.exists && (info as any).size) {
        const kb = ((info as any).size / 1024).toFixed(1)
        setFileSize(`${kb} KB`)
      }
    }

    setScreen('stopped')
  }

  // ── Send to Gemini ─────────────────────────────────────────────────────────

  async function sendToGemini() {
    const uri = uriRef.current
    if (!uri) return

    setScreen('sending'); setError(null)

    try {
      // 1. Read audio as base64
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      })

      // 2. POST to Gemini
      const res = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inlineData: { mimeType: 'audio/mp4', data: base64 } },
              { text: PROMPT },
            ],
          }],
          generationConfig: { temperature: 0.1 },
        }),
      })

      if (!res.ok) {
        const body = await res.text()
        throw new Error(`Gemini ${res.status}: ${body}`)
      }

      const json  = await res.json()
      const text: string = json.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
      setRawText(text)

      const parsed = extractJSON(text)
      setResults(parsed ?? [])
      setScreen('done')

    } catch (e: any) {
      setError(e.message ?? 'حدث خطأ غير متوقع')
      setScreen('stopped')
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <View style={s.root}>

      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <Text style={s.headerTitle}>🎙️ اختبار التسجيل الصوتي</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

        {/* ── Status card ── */}
        <View style={[s.statusCard, screen === 'recording' && s.statusCardActive]}>
          {screen === 'idle' && <>
            <Text style={s.statusEmoji}>🎙️</Text>
            <Text style={s.statusTitle}>جاهز للتسجيل</Text>
            <Text style={s.statusHint}>اضغط الزر وتحدث عن الخلايا واحدة تلو الأخرى</Text>
          </>}

          {screen === 'recording' && <>
            <View style={s.recDot} />
            <Text style={s.recTime}>{fmtTime(elapsed)}</Text>
            <Text style={s.statusHint}>جارٍ التسجيل — تحدث بوضوح</Text>
          </>}

          {screen === 'stopped' && <>
            <Text style={s.statusEmoji}>✅</Text>
            <Text style={s.statusTitle}>انتهى التسجيل</Text>
            {fileSize && <Text style={s.statusHint}>حجم الملف: {fileSize}</Text>}
          </>}

          {screen === 'sending' && <>
            <ActivityIndicator color={colors.amber[500]} size="large" />
            <Text style={[s.statusTitle, { marginTop: 12 }]}>جارٍ الإرسال إلى Gemini…</Text>
            <Text style={s.statusHint}>قد يستغرق بضع ثوانٍ</Text>
          </>}

          {screen === 'done' && <>
            <Text style={s.statusEmoji}>🤖</Text>
            <Text style={s.statusTitle}>اكتملت المعالجة</Text>
            <Text style={s.statusHint}>
              {results.length > 0
                ? `استُخرجت ${results.length} خلية`
                : 'لم تُستخرج أي خلية — جرب مرة أخرى'}
            </Text>
          </>}
        </View>

        {/* ── Action buttons ── */}
        {screen === 'idle' && (
          <Pressable style={s.bigBtn} onPress={startRecording}>
            <Text style={s.bigBtnText}>🎙️  ابدأ التسجيل</Text>
          </Pressable>
        )}

        {screen === 'recording' && (
          <Pressable style={[s.bigBtn, s.bigBtnStop]} onPress={stopRecording}>
            <Text style={s.bigBtnText}>■  أوقف التسجيل</Text>
          </Pressable>
        )}

        {screen === 'stopped' && (
          <View style={s.btnRow}>
            <Pressable style={[s.bigBtn, s.bigBtnGhost, { flex: 1 }]} onPress={startRecording}>
              <Text style={[s.bigBtnText, { color: colors.gray[700] }]}>🔄 إعادة</Text>
            </Pressable>
            <Pressable style={[s.bigBtn, { flex: 2 }]} onPress={sendToGemini}>
              <Text style={s.bigBtnText}>☁️  إرسال إلى Gemini</Text>
            </Pressable>
          </View>
        )}

        {screen === 'done' && (
          <Pressable style={[s.bigBtn, s.bigBtnGhost]} onPress={startRecording}>
            <Text style={[s.bigBtnText, { color: colors.gray[700] }]}>🎙️  تسجيل جديد</Text>
          </Pressable>
        )}

        {/* ── Error ── */}
        {error && (
          <View style={s.errorBox}>
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}

        {/* ── Debug: list available models ── */}
        <Pressable style={[s.bigBtn, s.bigBtnGhost]} onPress={listModels}>
          <Text style={[s.bigBtnText, { color: colors.gray[500], fontSize: fontSizes.sm }]}>
            🔍 عرض النماذج المتاحة
          </Text>
        </Pressable>
        {modelList && (
          <View style={s.rawBox}>
            <Text style={s.rawText} selectable>{modelList}</Text>
          </View>
        )}

        {/* ── Extracted hive cards ── */}
        {results.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>الخلايا المستخرجة ✅</Text>
            {results.map((h, i) => <HiveCard key={i} hive={h} />)}
          </View>
        )}

        {/* ── Raw Gemini response (debug) ── */}
        {rawText != null && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>استجابة Gemini الخام 🔍</Text>
            <View style={s.rawBox}>
              <Text style={s.rawText} selectable>{rawText}</Text>
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  )
}

// ─── HiveCard ─────────────────────────────────────────────────────────────────

function HiveCard({ hive }: { hive: HiveResult }) {
  const health = hive.overall_health ? HEALTH[hive.overall_health] : null

  const strengthLabel = hive.population_strength === 'strong' ? '💪 قوية'
    : hive.population_strength === 'medium' ? '🤝 متوسطة'
    : hive.population_strength === 'weak'   ? '😔 ضعيفة' : null

  const weightLabel = hive.weight === 'heavy' ? '⚖️ ثقيلة'
    : hive.weight === 'light' ? '⚖️ خفيفة'
    : hive.weight === 'normal' ? '⚖️ عادية' : null

  const storesLabel = hive.honey_stores === 'full'    ? '🍯 ممتلئ'
    : hive.honey_stores === 'partial' ? '🍯 متوسط'
    : hive.honey_stores === 'low'     ? '🍯 قليل'
    : hive.honey_stores === 'empty'   ? '🍯 فارغ' : null

  const broodLabel = hive.brood_pattern === 'good' ? '🥚 حضنة ممتازة'
    : hive.brood_pattern === 'fair' ? '🥚 حضنة متوسطة'
    : hive.brood_pattern === 'poor' ? '🥚 حضنة ضعيفة' : null

  return (
    <View style={hc.card}>
      {/* Top row */}
      <View style={hc.topRow}>
        <View style={[hc.typePill,
          hive.inspection_type === 'full' ? hc.typeFull : hc.typeQuick]}>
          <Text style={hc.typePillText}>
            {hive.inspection_type === 'full' ? 'فحص كامل' : 'فحص سريع'}
          </Text>
        </View>
        <Text style={hc.label}>خلية {hive.label}</Text>
      </View>

      {/* Badges */}
      <View style={hc.badges}>
        {health && (
          <View style={[hc.badge, { backgroundColor: health.color + '22' }]}>
            <Text style={[hc.badgeText, { color: health.color }]}>{health.label}</Text>
          </View>
        )}
        {hive.queen_seen != null && (
          <View style={hc.badge}>
            <Text style={hc.badgeText}>
              {hive.queen_seen ? '👑 الملكة موجودة' : '👑 الملكة غائبة'}
            </Text>
          </View>
        )}
        {strengthLabel && <View style={hc.badge}><Text style={hc.badgeText}>{strengthLabel}</Text></View>}
        {weightLabel   && <View style={hc.badge}><Text style={hc.badgeText}>{weightLabel}</Text></View>}
        {storesLabel   && <View style={hc.badge}><Text style={hc.badgeText}>{storesLabel}</Text></View>}
        {broodLabel    && <View style={hc.badge}><Text style={hc.badgeText}>{broodLabel}</Text></View>}
        {hive.varroa_count != null && (
          <View style={hc.badge}>
            <Text style={hc.badgeText}>🦠 فاروا: {hive.varroa_count}</Text>
          </View>
        )}
      </View>

      {hive.notes ? <Text style={hc.notes}>{hive.notes}</Text> : null}
    </View>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.gray[50] },

  header: {
    backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 14,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn:     { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText: { color: colors.white, fontSize: fontSizes.lg },
  headerTitle: { fontSize: fontSizes.base, fontWeight: '700', color: colors.white },

  body: { padding: 20, gap: 16 },

  // Status card
  statusCard: {
    backgroundColor: colors.white, borderRadius: 20, padding: 28,
    alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: colors.gray[100],
    shadowColor: colors.black, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 8, elevation: 3,
  },
  statusCardActive: { borderColor: colors.red[500], borderWidth: 2, backgroundColor: '#fff5f5' },
  statusEmoji:  { fontSize: 48 },
  statusTitle:  { fontSize: fontSizes.lg, fontWeight: '700', color: colors.gray[900], textAlign: 'center' },
  statusHint:   { fontSize: fontSizes.sm, color: colors.gray[400], textAlign: 'center' },

  // Recording indicator
  recDot: {
    width: 16, height: 16, borderRadius: 8, backgroundColor: colors.red[500],
    marginBottom: 4,
    // pulse would need Animated — keep it simple for the test
  },
  recTime: { fontSize: 52, fontWeight: '800', color: colors.red[500], fontVariant: ['tabular-nums'] },

  // Buttons
  bigBtn: {
    backgroundColor: colors.amber[500], borderRadius: 18,
    paddingVertical: 20, paddingHorizontal: 24,
    alignItems: 'center', justifyContent: 'center',
  },
  bigBtnStop:  { backgroundColor: colors.red[500] },
  bigBtnGhost: { backgroundColor: colors.gray[100] },
  bigBtnText:  { color: colors.white, fontSize: fontSizes.lg, fontWeight: '800' },
  btnRow: { flexDirection: 'row', gap: 12 },

  // Error
  errorBox:  { backgroundColor: colors.red[50], borderRadius: 14, padding: 16 },
  errorText: { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },

  // Results
  section:      { gap: 10 },
  sectionTitle: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[400], textAlign: 'right' },

  // Raw box
  rawBox:  { backgroundColor: colors.gray[900], borderRadius: 12, padding: 14 },
  rawText: { color: colors.green[500], fontSize: 11, fontFamily: 'monospace' },
})

const hc = StyleSheet.create({
  card: {
    backgroundColor: colors.white, borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: colors.gray[100],
    shadowColor: colors.black, shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 1, gap: 10,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label:  { fontSize: fontSizes.lg, fontWeight: '800', color: colors.gray[900] },
  typePill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  typeFull:     { backgroundColor: colors.amber[100] },
  typeQuick:    { backgroundColor: colors.blue[100] },
  typePillText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.gray[700] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  badge:     { backgroundColor: colors.gray[100], borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontSize: fontSizes.xs, color: colors.gray[600], fontWeight: '600' },
  notes:     { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', lineHeight: 18 },
})
