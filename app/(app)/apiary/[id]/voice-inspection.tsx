import { useState, useRef, useEffect } from 'react'
import {
  View, Text, Pressable, ScrollView, Switch,
  StyleSheet, ActivityIndicator, Alert, TextInput, Vibration,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { Audio } from 'expo-av'
import * as FileSystem from 'expo-file-system/legacy'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from '../../../../lib/supabase'
import { useAuth } from '../../../../contexts/AuthContext'
import { colors, fontSizes } from '../../../../lib/theme'

// ─── Types ────────────────────────────────────────────────────────────────────

type Phase =
  | 'idle'
  | 'recording'
  | 'analyzing'
  | 'review'
  | 'saving'
  | 'done'
  | 'stopped'   // analysis failed — show error + retry
  | 'offline'   // no internet — file saved locally

interface DbHive {
  hive_id: string
  label:   string
}

interface Extracted {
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

interface ReviewItem extends Extracted {
  matched: DbHive | null
  skip:    boolean
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_KEY    = process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? ''
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`

/** Speech-optimised recording — ~80 % smaller than HIGH_QUALITY, plenty for Gemini */
const SPEECH_OPTIONS: Audio.RecordingOptions = {
  android: {
    extension:        '.m4a',
    outputFormat:     Audio.AndroidOutputFormat.MPEG_4,
    audioEncoder:     Audio.AndroidAudioEncoder.AAC,
    sampleRate:       16000,
    numberOfChannels: 1,
    bitRate:          32000,
  },
  ios: {
    extension:          '.m4a',
    outputFormat:       Audio.IOSOutputFormat.MPEG4AAC,
    audioQuality:       Audio.IOSAudioQuality.MEDIUM,
    sampleRate:         16000,
    numberOfChannels:   1,
    bitRate:            32000,
    linearPCMBitDepth:  16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat:   false,
  },
  web: {},
}

const PROMPT = `أنت مساعد متخصص في تسجيل فحوصات خلايا النحل باللهجة السورية والعربية الفصحى.
استخرج من هذا التسجيل الصوتي البيانات المنظمة لكل خلية نحل مذكورة.

لكل خلية استخرج:
- label: رقم أو اسم الخلية كما ذُكر بالأرقام الغربية (مثل "24" وليس "٢٤")
- inspection_type: "full" إذا فُتحت الخلية وفُحصت من الداخل، "quick" للفحص السريع من الخارج
- overall_health: رقم 2-5 أو null
- queen_seen: true/false/null
- brood_pattern: عدد براويز الحضنة كنص رقمي (مثل "10") أو null
- honey_stores: "full"/"partial"/"low"/"empty"/null
- population_strength: "strong"/"medium"/"weak"/null
- varroa_count: مستوى الفاروا: خفيفة=1 | متوسطة=2 | كثيرة/عالية=3 | null إذا لم يُذكر
- weight: "heavy"/"normal"/"light"/null
- notes: ملاحظات إضافية بالعربية أو null

تفسير الصحة العامة: ممتازة=5 | جيدة=4 | وسط/متوسطة=3 | ضعيفة/سيئة=2
ثقيلة/تقيلة=heavy | خفيفة=light | الملكة موجودة/شفت الملكة=queen_seen:true | ما في ملكة=queen_seen:false

أرجع JSON array فقط بدون أي نص إضافي. مثال: [{"label":"24","inspection_type":"full",...}]
إذا لم تُذكر أي خلية: []`

// 4-level scale since session 01; legacy 1 shown as ضعيفة
const HEALTH: Record<number, { label: string; color: string }> = {
  1: { label: 'ضعيفة',  color: colors.red[600]   },
  2: { label: 'ضعيفة',  color: colors.red[500]   },
  3: { label: 'وسط',    color: colors.amber[500] },
  4: { label: 'جيدة',   color: colors.green[600] },
  5: { label: 'ممتازة', color: colors.green[700] },
}

const QUEUE_KEY = '@almanhal_voice_queue'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayISO() { return new Date().toISOString().split('T')[0] }

function fmtTime(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function normLabel(s: string): string {
  return s
    .replace(/خلية\s*/gi, '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim()
    .toLowerCase()
}

function matchHive(label: string, hives: DbHive[]): DbHive | null {
  const n = normLabel(label)
  return hives.find(h => normLabel(h.label) === n) ?? null
}

function buildNotes(item: ReviewItem): string | null {
  const parts: string[] = []
  if (item.inspection_type === 'quick') parts.push('فحص سريع من الخارج')
  if (item.weight) {
    const w = item.weight === 'heavy' ? 'ثقيلة' : item.weight === 'light' ? 'خفيفة' : 'عادية'
    parts.push(`الوزن: ${w}`)
  }
  if (item.notes) parts.push(item.notes)
  return parts.length ? parts.join(' · ') : null
}

function extractJSON(text: string): Extracted[] | null {
  const m = text.match(/\[[\s\S]*\]/)
  if (!m) return null
  try { return JSON.parse(m[0]) } catch { return null }
}

function isNetworkError(msg: string): boolean {
  return (
    msg.includes('Network request failed') ||
    msg.includes('Failed to fetch') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('انتهت مهلة')
  )
}

/** Send JSON body via XHR so we get real upload progress */
function sendWithProgress(
  body: string,
  onPct: (pct: number) => void,
  onUploadDone: () => void,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', GEMINI_URL)
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.timeout = 120_000

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100))
    }
    xhr.upload.onload = () => { onPct(100); onUploadDone() }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve(JSON.parse(xhr.responseText)) }
        catch { reject(new Error('استجابة غير صالحة من Gemini')) }
      } else {
        reject(new Error(`Gemini ${xhr.status}: ${xhr.responseText.slice(0, 200)}`))
      }
    }
    xhr.onerror   = () => reject(new Error('Network request failed'))
    xhr.ontimeout = () => reject(new Error('انتهت مهلة الاتصال'))
    xhr.send(body)
  })
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function VoiceInspection() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()

  const [phase,       setPhase]       = useState<Phase>('idle')
  const [elapsed,     setElapsed]     = useState(0)
  const [apiaryName,  setApiaryName]  = useState('')
  const [dbHives,     setDbHives]     = useState<DbHive[]>([])
  const [items,       setItems]       = useState<ReviewItem[]>([])
  const [checkDate,   setCheckDate]   = useState(todayISO())
  const [savedCount,  setSavedCount]  = useState(0)
  const [error,       setError]       = useState<string | null>(null)
  const [uploadPct,   setUploadPct]   = useState(0)
  const [uploadDone,  setUploadDone]  = useState(false)
  const [hasQueued,   setHasQueued]   = useState(false)

  const recRef   = useRef<Audio.Recording | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const uriRef   = useRef<string | null>(null)

  // ── On mount: check offline queue ─────────────────────────────────────────

  useEffect(() => {
    checkQueue()
  }, [])

  // ── Load apiary + hives ────────────────────────────────────────────────────

  useEffect(() => {
    if (!id) return
    ;(async () => {
      const [apRes, hivesRes] = await Promise.all([
        supabase.from('apiaries').select('name').eq('apiary_id', id).single(),
        supabase.from('hives').select('hive_id, label').eq('apiary_id', id).eq('status', 'active').order('label'),
      ])
      setApiaryName(apRes.data?.name ?? '')
      setDbHives(hivesRes.data ?? [])
    })()
  }, [id])

  // ── Cleanup on unmount ─────────────────────────────────────────────────────

  useEffect(() => () => {
    timerRef.current && clearInterval(timerRef.current)
    recRef.current?.stopAndUnloadAsync().catch(() => {})
  }, [])

  // ── Offline queue helpers ──────────────────────────────────────────────────

  async function checkQueue() {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY)
      if (!raw) return
      const queue: any[] = JSON.parse(raw)
      setHasQueued(queue.some(q => q.apiaryId === id))
    } catch {}
  }

  async function saveToQueue(uri: string): Promise<string | null> {
    try {
      const filename = `inspection_${Date.now()}.m4a`
      const dest = (FileSystem.documentDirectory ?? '') + filename
      await FileSystem.copyAsync({ from: uri, to: dest })

      const raw = await AsyncStorage.getItem(QUEUE_KEY)
      const queue: any[] = raw ? JSON.parse(raw) : []
      queue.push({ uri: dest, apiaryId: id, timestamp: Date.now() })
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
      setHasQueued(true)
      return dest
    } catch (err) {
      console.error('Queue save failed:', err)
      return null
    }
  }

  async function retryQueued() {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY)
      if (!raw) return
      const queue: any[] = JSON.parse(raw)
      const item = queue.find(q => q.apiaryId === id)
      if (!item) return

      uriRef.current = item.uri

      // Remove from queue immediately
      const remaining = queue.filter(q => q !== item)
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining))
      if (!remaining.some(q => q.apiaryId === id)) setHasQueued(false)

      await analyze()
    } catch {}
  }

  // ── Record ─────────────────────────────────────────────────────────────────

  async function startRecording() {
    setError(null)
    const { granted } = await Audio.requestPermissionsAsync()
    if (!granted) { Alert.alert('الإذن مطلوب', 'يرجى منح إذن الميكروفون'); return }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true })

    const rec = new Audio.Recording()
    await rec.prepareToRecordAsync(SPEECH_OPTIONS)
    await rec.startAsync()
    recRef.current = rec
    setElapsed(0)
    setPhase('recording')
    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
  }

  async function stopRecording() {
    if (!recRef.current) return
    timerRef.current && clearInterval(timerRef.current)
    try { await recRef.current.stopAndUnloadAsync() } catch {}
    uriRef.current = recRef.current.getURI() ?? null
    recRef.current = null
    // ── auto-analyze immediately, no extra button ──────────────────────────
    await analyze()
  }

  // ── Analyze ────────────────────────────────────────────────────────────────

  async function analyze() {
    const uri = uriRef.current
    if (!uri) return
    setPhase('analyzing')
    setError(null)
    setUploadPct(0)
    setUploadDone(false)

    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      })

      const body = JSON.stringify({
        contents: [{ parts: [
          { inlineData: { mimeType: 'audio/mp4', data: base64 } },
          { text: PROMPT },
        ]}],
        generationConfig: { temperature: 0.1 },
      })

      const json = await sendWithProgress(body, setUploadPct, () => setUploadDone(true))

      const text: string = json.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
      const extracted = extractJSON(text)

      if (!extracted || extracted.length === 0) {
        setError('لم يتم اكتشاف أي خلايا في التسجيل. حاول مرة أخرى وتحدث بوضوح.')
        setPhase('stopped')
        return
      }

      const reviewed: ReviewItem[] = extracted.map(e => ({
        ...e,
        matched: matchHive(e.label, dbHives),
        skip:    false,
      }))

      setItems(reviewed)
      setCheckDate(todayISO())
      setPhase('review')

      // Vibrate to alert dad (works in Expo Go + production APK)
      // Pattern: short-pause-long = "done!"
      Vibration.vibrate([0, 150, 100, 400])

    } catch (e: any) {
      const msg: string = e?.message ?? ''
      if (isNetworkError(msg.toLowerCase())) {
        const dest = await saveToQueue(uri)
        if (dest) uriRef.current = dest   // point to persistent copy for future retry
        setPhase('offline')
      } else {
        setError(msg || 'حدث خطأ أثناء التحليل')
        setPhase('stopped')
      }
    }
  }

  // ── Edit review items ──────────────────────────────────────────────────────

  function updateItem(index: number, updates: Partial<ReviewItem>) {
    setItems(prev => prev.map((it, i) => i === index ? { ...it, ...updates } : it))
  }

  function toggleSkip(index: number) {
    setItems(prev => prev.map((it, i) => i === index ? { ...it, skip: !it.skip } : it))
  }

  // ── Save ───────────────────────────────────────────────────────────────────

  async function saveAll() {
    const toSave = items.filter(it => it.matched && !it.skip)
    if (toSave.length === 0) { Alert.alert('تنبيه', 'لا توجد فحوصات للحفظ'); return }
    setPhase('saving')

    const records = toSave.map(it => ({
      user_id:             session!.user.id,
      hive_id:             it.matched!.hive_id,
      apiary_id:           id,
      check_date:          checkDate,
      overall_health:      it.overall_health,
      queen_seen:          it.queen_seen,
      brood_pattern:       it.brood_pattern,
      honey_stores:        it.honey_stores,
      population_strength: it.population_strength,
      varroa_count:        it.varroa_count,
      notes:               buildNotes(it),
    }))

    const { error: err } = await supabase.from('inspections').insert(records)
    if (err) { setError(err.message); setPhase('review'); return }

    setSavedCount(toSave.length)
    setPhase('done')
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  const matchedCount   = items.filter(it => it.matched && !it.skip).length
  const unmatchedCount = items.filter(it => !it.matched).length

  return (
    <View style={s.root}>

      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backBtnText}>→</Text>
        </Pressable>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>🎙️ فحص صوتي</Text>
          {apiaryName ? <Text style={s.headerSub}>{apiaryName}</Text> : null}
        </View>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

        {/* ── IDLE ── */}
        {phase === 'idle' && (
          <>
            {/* Queued recording banner */}
            {hasQueued && (
              <Pressable style={s.queuedBanner} onPress={retryQueued}>
                <Text style={s.queuedBannerText}>
                  📤  يوجد تسجيل محفوظ — اضغط للإرسال الآن
                </Text>
              </Pressable>
            )}

            <View style={s.infoCard}>
              <Text style={s.infoText}>
                {dbHives.length} خلية نشطة في هذا المنحل
              </Text>
              <Text style={s.infoHint}>
                اضغط التسجيل وتحدث عن الخلايا واحدة تلو الأخرى
              </Text>
            </View>
            <Pressable style={s.bigBtn} onPress={startRecording}>
              <Text style={s.bigBtnText}>🎙️  ابدأ التسجيل</Text>
            </Pressable>
          </>
        )}

        {/* ── RECORDING ── */}
        {phase === 'recording' && (
          <>
            <View style={[s.statusCard, s.statusCardRec]}>
              <View style={s.recDot} />
              <Text style={s.recTime}>{fmtTime(elapsed)}</Text>
              <Text style={s.statusHint}>جارٍ التسجيل — تحدث بوضوح</Text>
            </View>
            <Pressable style={[s.bigBtn, s.bigBtnStop]} onPress={stopRecording}>
              <Text style={s.bigBtnText}>■  أوقف التسجيل</Text>
            </Pressable>
          </>
        )}

        {/* ── ANALYZING (upload + processing) ── */}
        {phase === 'analyzing' && (
          <View style={s.statusCard}>
            {!uploadDone ? (
              <>
                <Text style={s.statusTitle}>جارٍ الإرسال إلى Gemini</Text>
                <View style={s.progressTrack}>
                  <View style={[s.progressFill, { width: `${uploadPct}%` as any }]} />
                </View>
                <Text style={s.statusHint}>{uploadPct > 0 ? `${uploadPct}%` : 'جارٍ التحضير…'}</Text>
              </>
            ) : (
              <>
                <ActivityIndicator color={colors.amber[500]} size="large" />
                <Text style={[s.statusTitle, { marginTop: 12 }]}>جارٍ تحليل التسجيل…</Text>
                <Text style={s.statusHint}>Gemini يستخرج بيانات الخلايا</Text>
              </>
            )}
          </View>
        )}

        {/* ── STOPPED (analysis error + retry) ── */}
        {phase === 'stopped' && (
          <>
            <View style={s.statusCard}>
              <Text style={s.statusEmoji}>⚠️</Text>
              <Text style={s.statusTitle}>حدث خطأ في التحليل</Text>
            </View>
            {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}
            <View style={s.btnRow}>
              <Pressable style={[s.bigBtn, s.bigBtnGhost, { flex: 1 }]} onPress={startRecording}>
                <Text style={[s.bigBtnText, { color: colors.gray[700] }]}>🔄 تسجيل جديد</Text>
              </Pressable>
              <Pressable style={[s.bigBtn, { flex: 2 }]} onPress={analyze}>
                <Text style={s.bigBtnText}>🔁 إعادة المحاولة</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* ── OFFLINE ── */}
        {phase === 'offline' && (
          <>
            <View style={s.statusCard}>
              <Text style={s.statusEmoji}>📵</Text>
              <Text style={s.statusTitle}>لا يوجد اتصال بالإنترنت</Text>
              <Text style={s.statusHint}>
                تم حفظ التسجيل محلياً. سيتم الإرسال تلقائياً عند الاتصال بالإنترنت
              </Text>
            </View>
            <View style={s.btnRow}>
              <Pressable
                style={[s.bigBtn, s.bigBtnGhost, { flex: 1 }]}
                onPress={() => { setPhase('idle'); setError(null) }}
              >
                <Text style={[s.bigBtnText, { color: colors.gray[700] }]}>↩ العودة</Text>
              </Pressable>
              <Pressable style={[s.bigBtn, { flex: 2 }]} onPress={analyze}>
                <Text style={s.bigBtnText}>📤 إعادة المحاولة</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* ── REVIEW ── */}
        {phase === 'review' && (
          <>
            <View style={s.reviewHeader}>
              <Text style={s.reviewTitle}>مراجعة النتائج ✎</Text>
              <Text style={s.reviewSub}>
                {matchedCount} خلية جاهزة للحفظ
                {unmatchedCount > 0 ? ` · ${unmatchedCount} غير موجودة` : ''}
              </Text>
            </View>

            {/* Shared inspection date */}
            <View style={s.dateCard}>
              <Text style={s.dateLabel}>تاريخ الفحص</Text>
              <TextInput
                style={s.dateInput}
                value={checkDate}
                onChangeText={setCheckDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.gray[400]}
                textAlign="right"
                keyboardType="numbers-and-punctuation"
              />
            </View>

            {items.map((it, i) => (
              <ReviewCard
                key={i}
                item={it}
                onToggleSkip={() => toggleSkip(i)}
                onUpdate={updates => updateItem(i, updates)}
              />
            ))}

            {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}

            <Pressable
              style={[s.bigBtn, matchedCount === 0 && { opacity: 0.4 }]}
              onPress={saveAll}
              disabled={matchedCount === 0}
            >
              <Text style={s.bigBtnText}>💾  حفظ {matchedCount} فحص</Text>
            </Pressable>
          </>
        )}

        {/* ── SAVING ── */}
        {phase === 'saving' && (
          <View style={s.statusCard}>
            <ActivityIndicator color={colors.amber[500]} size="large" />
            <Text style={[s.statusTitle, { marginTop: 12 }]}>جارٍ الحفظ…</Text>
          </View>
        )}

        {/* ── DONE ── */}
        {phase === 'done' && (
          <>
            <View style={s.statusCard}>
              <Text style={s.statusEmoji}>✅</Text>
              <Text style={s.statusTitle}>تم الحفظ بنجاح</Text>
              <Text style={s.statusHint}>تم حفظ {savedCount} فحص في قاعدة البيانات</Text>
            </View>
            <Pressable
              style={[s.bigBtn, s.bigBtnGhost]}
              onPress={() => { setPhase('idle'); setItems([]); setError(null) }}
            >
              <Text style={[s.bigBtnText, { color: colors.gray[700] }]}>🎙️ تسجيل جديد</Text>
            </Pressable>
            <Pressable style={s.bigBtn} onPress={() => router.back()}>
              <Text style={s.bigBtnText}>→ العودة للمنحل</Text>
            </Pressable>
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  )
}

// ─── ReviewCard ───────────────────────────────────────────────────────────────

function ReviewCard({
  item,
  onToggleSkip,
  onUpdate,
}: {
  item:          ReviewItem
  onToggleSkip:  () => void
  onUpdate:      (updates: Partial<ReviewItem>) => void
}) {
  const isMatched = !!item.matched

  function opt<T>(field: keyof ReviewItem, val: T, current: T | null | undefined) {
    const isSelected = current === val
    return {
      style:   [rc.opt, isSelected && rc.optSelected] as any,
      onPress: () => onUpdate({ [field]: isSelected ? null : val }),
      textStyle: [rc.optText, isSelected && rc.optTextSel] as any,
    }
  }

  return (
    <View style={[rc.card, item.skip && rc.cardSkipped,
      isMatched ? rc.cardMatched : rc.cardUnmatched]}>

      {/* Top row: status + inspection type toggle + hive label */}
      <View style={rc.topRow}>
        <View style={rc.topLeft}>
          <Text style={rc.statusIcon}>{isMatched ? '✅' : '⚠️'}</Text>
          <Pressable
            style={[rc.typePill, item.inspection_type === 'full' ? rc.typeFull : rc.typeQuick]}
            onPress={() => onUpdate({ inspection_type: item.inspection_type === 'full' ? 'quick' : 'full' })}
          >
            <Text style={rc.typePillText}>
              {item.inspection_type === 'full' ? 'فحص كامل' : 'فحص سريع'} ✎
            </Text>
          </Pressable>
        </View>
        <Text style={rc.label}>خلية {item.label}</Text>
      </View>

      {/* Unmatched warning */}
      {!isMatched && (
        <View style={rc.warningRow}>
          <Text style={rc.warningText}>
            لا توجد خلية بهذا الرقم في المنحل — لن يتم حفظها
          </Text>
        </View>
      )}

      {/* ── Editable fields (matched + not skipped only) ── */}
      {isMatched && !item.skip && (
        <View style={rc.fields}>

          {/* Overall health — 4 levels (session 01) */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>الصحة</Text>
            <View style={rc.healthBtns}>
              {([5, 4, 3, 2] as const).map(n => {
                const selected = item.overall_health === n
                return (
                  <Pressable
                    key={n}
                    style={[rc.healthBtn, selected && { backgroundColor: HEALTH[n].color }]}
                    onPress={() => onUpdate({ overall_health: selected ? null : n })}
                  >
                    <Text style={[rc.healthBtnText, selected && { color: colors.white }]}>{HEALTH[n].label}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Queen seen */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>الملكة</Text>
            <View style={rc.opts}>
              {([
                { v: true,  l: '👑 موجودة' },
                { v: false, l: '❌ غائبة'  },
              ] as { v: boolean; l: string }[]).map(({ v, l }) => {
                const o = opt('queen_seen', v, item.queen_seen)
                return (
                  <Pressable key={String(v)} style={o.style} onPress={o.onPress}>
                    <Text style={o.textStyle}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Brood frames (numeric, stored in brood_pattern) */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>براويز الحضنة</Text>
            <TextInput
              style={rc.numInput}
              value={item.brood_pattern ?? ''}
              onChangeText={t => onUpdate({ brood_pattern: t === '' ? null : t.replace(/[^0-9]/g, '') })}
              keyboardType="number-pad"
              placeholder="—"
              placeholderTextColor={colors.gray[400]}
              textAlign="center"
            />
          </View>

          {/* Honey stores */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>العسل</Text>
            <View style={rc.opts}>
              {([
                { v: 'full',    l: 'ممتلئ' },
                { v: 'partial', l: 'متوسط' },
                { v: 'low',     l: 'قليل'  },
                { v: 'empty',   l: 'فارغ'  },
              ] as { v: string; l: string }[]).map(({ v, l }) => {
                const o = opt('honey_stores', v, item.honey_stores)
                return (
                  <Pressable key={v} style={o.style} onPress={o.onPress}>
                    <Text style={o.textStyle}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Population strength */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>القوة</Text>
            <View style={rc.opts}>
              {([
                { v: 'strong', l: '💪 قوية'    },
                { v: 'medium', l: '✋ متوسطة'  },
                { v: 'weak',   l: '😔 ضعيفة'  },
              ] as { v: string; l: string }[]).map(({ v, l }) => {
                const o = opt('population_strength', v, item.population_strength)
                return (
                  <Pressable key={v} style={o.style} onPress={o.onPress}>
                    <Text style={o.textStyle}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Weight */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>الوزن</Text>
            <View style={rc.opts}>
              {([
                { v: 'heavy',  l: '⚖️ ثقيلة' },
                { v: 'normal', l: '⚖️ عادية' },
                { v: 'light',  l: '⚖️ خفيفة' },
              ] as { v: string; l: string }[]).map(({ v, l }) => {
                const o = opt('weight', v, item.weight)
                return (
                  <Pressable key={v} style={o.style} onPress={o.onPress}>
                    <Text style={o.textStyle}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Varroa level (1/2/3) */}
          <View style={rc.fieldRow}>
            <Text style={rc.fieldLabel}>فاروا</Text>
            <View style={rc.opts}>
              {([
                { v: 1, l: 'خفيفة'  },
                { v: 2, l: 'متوسطة' },
                { v: 3, l: 'كثيرة'  },
              ] as { v: number; l: string }[]).map(({ v, l }) => {
                const o = opt('varroa_count', v, item.varroa_count)
                return (
                  <Pressable key={v} style={o.style} onPress={o.onPress}>
                    <Text style={o.textStyle}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Notes */}
          <TextInput
            style={rc.notesInput}
            value={item.notes ?? ''}
            onChangeText={t => onUpdate({ notes: t || null })}
            placeholder="ملاحظات إضافية..."
            placeholderTextColor={colors.gray[400]}
            multiline
            textAlign="right"
            textAlignVertical="top"
          />

        </View>
      )}

      {/* Skip toggle (matched hives only) */}
      {isMatched && (
        <View style={rc.skipRow}>
          <Switch
            value={item.skip}
            onValueChange={onToggleSkip}
            trackColor={{ false: colors.green[500], true: colors.gray[300] }}
            thumbColor={colors.white}
            style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
          />
          <Text style={rc.skipLabel}>{item.skip ? 'متخطاة' : 'تحفظ'}</Text>
        </View>
      )}
    </View>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.gray[50] },

  header: {
    backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 14,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
  },
  backBtn:      { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText:  { color: colors.white, fontSize: fontSizes.lg },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle:  { fontSize: fontSizes.base, fontWeight: '700', color: colors.white },
  headerSub:    { fontSize: fontSizes.xs, color: colors.gray[400], marginTop: 2 },

  body: { padding: 20, gap: 14 },

  queuedBanner: {
    backgroundColor: colors.amber[500], borderRadius: 14,
    padding: 14, alignItems: 'center',
  },
  queuedBannerText: { color: colors.white, fontSize: fontSizes.sm, fontWeight: '700' },

  infoCard: {
    backgroundColor: colors.amber[100], borderRadius: 14, padding: 16, gap: 4,
  },
  infoText: { fontSize: fontSizes.base, fontWeight: '700', color: colors.amber[600], textAlign: 'right' },
  infoHint: { fontSize: fontSizes.sm, color: colors.amber[600], textAlign: 'right' },

  statusCard: {
    backgroundColor: colors.white, borderRadius: 20, padding: 28,
    alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.gray[100],
  },
  statusCardRec: { borderColor: colors.red[500], borderWidth: 2, backgroundColor: '#fff5f5' },
  statusEmoji:   { fontSize: 48 },
  statusTitle:   { fontSize: fontSizes.lg, fontWeight: '700', color: colors.gray[900], textAlign: 'center' },
  statusHint:    { fontSize: fontSizes.sm, color: colors.gray[400], textAlign: 'center' },
  recDot:        { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.red[500] },
  recTime:       { fontSize: 52, fontWeight: '800', color: colors.red[500] },

  progressTrack: {
    width: '100%', height: 8, backgroundColor: colors.gray[200],
    borderRadius: 4, overflow: 'hidden', marginTop: 8,
  },
  progressFill: {
    height: '100%', backgroundColor: colors.amber[500], borderRadius: 4,
  },

  bigBtn:      { backgroundColor: colors.amber[500], borderRadius: 18, paddingVertical: 20, alignItems: 'center' },
  bigBtnStop:  { backgroundColor: colors.red[500] },
  bigBtnGhost: { backgroundColor: colors.gray[100] },
  bigBtnText:  { color: colors.white, fontSize: fontSizes.lg, fontWeight: '800' },
  btnRow:      { flexDirection: 'row', gap: 12 },

  errorBox:  { backgroundColor: colors.red[50], borderRadius: 14, padding: 14 },
  errorText: { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },

  reviewHeader: { alignItems: 'flex-end' },
  reviewTitle:  { fontSize: fontSizes.lg, fontWeight: '800', color: colors.gray[900] },
  reviewSub:    { fontSize: fontSizes.sm, color: colors.gray[400], marginTop: 2 },

  dateCard: {
    backgroundColor: colors.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.gray[100],
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  dateLabel: { fontSize: fontSizes.xs, color: colors.gray[500] },
  dateInput: { fontSize: fontSizes.base, color: colors.gray[900], fontWeight: '600' },
})

const rc = StyleSheet.create({
  card: {
    backgroundColor: colors.white, borderRadius: 16, padding: 14,
    borderWidth: 1.5, gap: 10,
    shadowColor: colors.black, shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
  },
  cardMatched:   { borderColor: colors.green[500] },
  cardUnmatched: { borderColor: colors.amber[400], backgroundColor: '#fffbeb' },
  cardSkipped:   { opacity: 0.45, borderColor: colors.gray[200] },

  topRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topLeft:    { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusIcon: { fontSize: 16 },
  label:      { fontSize: fontSizes.lg, fontWeight: '800', color: colors.gray[900] },

  typePill:     { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  typeFull:     { backgroundColor: colors.amber[100] },
  typeQuick:    { backgroundColor: colors.blue[100] },
  typePillText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.gray[700] },

  warningRow:  { backgroundColor: colors.amber[100], borderRadius: 8, padding: 8 },
  warningText: { fontSize: fontSizes.xs, color: colors.amber[600], textAlign: 'right' },

  // ── Editable fields ──────────────────────────────────────────────────────────
  fields:   { gap: 8, paddingTop: 4 },
  fieldRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 8,
  },
  fieldLabel: {
    fontSize: fontSizes.xs, color: colors.gray[500],
    textAlign: 'right', minWidth: 48,
  },

  // Health 1-5 circle buttons
  healthBtns: { flexDirection: 'row', gap: 6 },
  healthBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.gray[100],
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.gray[200],
  },
  healthBtnText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[600] },

  // Option chip row
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, justifyContent: 'flex-end', flex: 1 },
  opt: {
    borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5,
    backgroundColor: colors.gray[100], borderWidth: 1, borderColor: colors.gray[200],
  },
  optSelected:  { backgroundColor: colors.amber[500], borderColor: colors.amber[500] },
  optText:      { fontSize: fontSizes.xs, color: colors.gray[700] },
  optTextSel:   { color: colors.white, fontWeight: '700' },

  // Varroa count input
  numInput: {
    width: 64, height: 34, borderRadius: 8,
    backgroundColor: colors.gray[100], borderWidth: 1, borderColor: colors.gray[200],
    fontSize: fontSizes.sm, color: colors.gray[900], paddingHorizontal: 4,
  },

  // Notes text input
  notesInput: {
    backgroundColor: colors.gray[50], borderRadius: 10,
    borderWidth: 1, borderColor: colors.gray[200],
    padding: 10, fontSize: fontSizes.xs, color: colors.gray[900],
    minHeight: 48,
  },

  // ── Skip toggle ──────────────────────────────────────────────────────────────
  skipRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6,
    borderTopWidth: 1, borderTopColor: colors.gray[100], paddingTop: 8,
  },
  skipLabel: { fontSize: fontSizes.xs, color: colors.gray[500] },
})
