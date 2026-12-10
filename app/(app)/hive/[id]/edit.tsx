import { useEffect, useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { useAuth } from '../../../../contexts/AuthContext'
import { colors, fontSizes } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

const STATUS_OPTIONS = [
  { value: 'active', label: 'نشطة'      },
  { value: 'dead',   label: 'ميتة'      },
  { value: 'sold',   label: 'مباعة'     },
  { value: 'merged', label: 'مدمجة'     },
]

const ORIGIN_OPTIONS = [
  { value: 'swarm',   label: 'طرد طبيعي'  },
  { value: 'bought',  label: 'مشتراة'     },
  { value: 'split',   label: 'تقسيم'      },
  { value: 'unknown', label: 'غير معروف'  },
]

const INITIAL_CATEGORIES = ['queen', 'swarm_buy', 'box', 'frames_wax', 'tools'] as const
const INITIAL_COST_LABELS: Record<string, string> = {
  queen:      'ملكة 👑',
  swarm_buy:  'طرد / نواة 🐝',
  box:        'صندوق الخلية 📦',
  frames_wax: 'إطارات وشمع 🖼️',
  tools:      'أدوات 🔧',
}

const QUEEN_SOURCE_OPTIONS = [
  { value: 'bought', label: 'مشتراة 🛒'      },
  { value: 'raised', label: 'تربية ذاتية 🐝' },
]

type CostEntry = { expense_id: string | null; amount: string }

function todayISO() { return new Date().toISOString().split('T')[0] }

export default function EditHive() {
  const router      = useRouter()
  const { id }      = useLocalSearchParams<{ id: string }>()
  const { session } = useAuth()

  const [label,          setLabel]          = useState('')
  const [status,         setStatus]         = useState('active')
  const [origin,         setOrigin]         = useState('unknown')
  const [queenInstalled, setQueenInstalled] = useState('')
  const [apiaryId,       setApiaryId]       = useState<string | null>(null)
  const [costs,          setCosts]          = useState<Record<string, CostEntry>>(
    Object.fromEntries(INITIAL_CATEGORIES.map(c => [c, { expense_id: null, amount: '' }]))
  )
  const [loading, setLoading] = useState(true)
  const [saving,  setSaving]  = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  // Queen replacement (تبديل ملكة) — recorded as a 'queen' expense + new queen_installed date
  const [qrDate,   setQrDate]   = useState(todayISO())
  const [qrSource, setQrSource] = useState<string | null>(null)
  const [qrPrice,  setQrPrice]  = useState('')
  const [qrSaving, setQrSaving] = useState(false)

  // Hive lineage on split — active only once hives.parent_hive_id exists in the DB
  const [lineageSupported, setLineageSupported] = useState(false)
  const [parentHiveId,     setParentHiveId]     = useState<string | null>(null)
  const [siblingHives,     setSiblingHives]     = useState<{ hive_id: string; label: string }[]>([])

  useEffect(() => {
    async function load() {
      const [hiveRes, expensesRes] = await Promise.all([
        supabase.from('hives')
          .select('label, status, origin, queen_installed, apiary_id')
          .eq('hive_id', id)
          .single(),
        supabase.from('hive_expenses')
          .select('expense_id, category, amount')
          .eq('hive_id', id)
          .in('category', [...INITIAL_CATEGORIES]),
      ])

      if (hiveRes.data) {
        setLabel(hiveRes.data.label ?? '')
        setStatus(hiveRes.data.status ?? 'active')
        setOrigin(hiveRes.data.origin ?? 'unknown')
        setQueenInstalled(hiveRes.data.queen_installed ?? '')
        setApiaryId(hiveRes.data.apiary_id ?? null)

        // lineage: probe the optional parent_hive_id column (added by migration);
        // before the migration this select fails and the lineage UI stays hidden
        const parentRes = await supabase.from('hives')
          .select('parent_hive_id').eq('hive_id', id).single()
        if (!parentRes.error) {
          setLineageSupported(true)
          setParentHiveId(parentRes.data?.parent_hive_id ?? null)
          if (hiveRes.data.apiary_id) {
            const { data: sibs } = await supabase.from('hives')
              .select('hive_id, label')
              .eq('apiary_id', hiveRes.data.apiary_id)
              .neq('hive_id', id)
              .order('label')
            setSiblingHives(sibs ?? [])
          }
        }
      }

      if (expensesRes.data) {
        setCosts(prev => {
          const next = { ...prev }
          for (const row of expensesRes.data) {
            // take the first row found per category (initial costs shouldn't repeat)
            if (next[row.category] && !next[row.category].expense_id) {
              next[row.category] = { expense_id: row.expense_id, amount: String(row.amount) }
            }
          }
          return next
        })
      }

      setLoading(false)
    }
    load()
  }, [id])

  function setCostAmount(cat: string, value: string) {
    setCosts(prev => ({ ...prev, [cat]: { ...prev[cat], amount: value } }))
  }

  async function recordQueenReplacement() {
    if (!qrSource) { setError('اختر مصدر الملكة الجديدة'); return }
    setQrSaving(true); setError(null)

    const sourceLabel = qrSource === 'bought' ? 'مشتراة' : 'تربية ذاتية'
    const price = qrPrice.trim() ? parseFloat(qrPrice) : 0

    const { error: expErr } = await supabase.from('hive_expenses').insert({
      user_id:      session!.user.id,
      hive_id:      id,
      apiary_id:    apiaryId,
      expense_date: qrDate,
      category:     'queen',
      amount:       price,
      notes:        `تبديل ملكة — ${sourceLabel}`,
    })
    if (expErr) { setError(expErr.message); setQrSaving(false); return }

    const { error: hiveErr } = await supabase.from('hives')
      .update({ queen_installed: qrDate })
      .eq('hive_id', id)
    if (hiveErr) { setError(hiveErr.message); setQrSaving(false); return }

    setQueenInstalled(qrDate)
    setQrSource(null)
    setQrPrice('')
    setQrSaving(false)
    Alert.alert('تم ✅', `تم تسجيل تبديل الملكة (${sourceLabel}).`)
  }

  async function save() {
    if (!label.trim()) { setError('رمز الخلية مطلوب'); return }
    setSaving(true); setError(null)

    // Update hive basics
    const { error: hiveErr } = await supabase
      .from('hives')
      .update({
        label:           label.trim(),
        status,
        origin,
        queen_installed: queenInstalled || null,
        ...(lineageSupported && {
          parent_hive_id: origin === 'split' ? parentHiveId : null,
        }),
      })
      .eq('hive_id', id)

    if (hiveErr) { setError(hiveErr.message); setSaving(false); return }

    // Sync initial costs: update / delete / insert as needed
    for (const cat of INITIAL_CATEGORIES) {
      const { expense_id, amount } = costs[cat]
      const val = amount.trim()

      if (expense_id && val) {
        await supabase.from('hive_expenses')
          .update({ amount: parseFloat(val) })
          .eq('expense_id', expense_id)
      } else if (expense_id && !val) {
        await supabase.from('hive_expenses')
          .delete()
          .eq('expense_id', expense_id)
      } else if (!expense_id && val) {
        await supabase.from('hive_expenses').insert({
          user_id:      session!.user.id,
          hive_id:      id,
          apiary_id:    apiaryId,
          expense_date: todayISO(),
          category:     cat,
          amount:       parseFloat(val),
        })
      }
    }

    router.back()
  }

  if (loading) return (
    <View style={s.center}>
      <ActivityIndicator color={colors.amber[500]} size="large" />
    </View>
  )

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.root}>

        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>تعديل الخلية ✏️</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Label */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>رمز الخلية *</Text>
              <TextInput
                style={s.input} value={label} onChangeText={setLabel}
                placeholder="مثال: A1" placeholderTextColor={colors.gray[400]}
                textAlign="right"
              />
            </View>
          </View>

          {/* Status */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>حالة الخلية</Text>
              <ChipRow
                options={STATUS_OPTIONS}
                value={status}
                onChange={v => v && setStatus(v)}
              />
            </View>
          </View>

          {/* Origin */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>مصدر الخلية</Text>
              <ChipRow
                options={ORIGIN_OPTIONS}
                value={origin}
                onChange={v => v && setOrigin(v)}
              />
            </View>
          </View>

          {/* Parent hive (lineage) — only for split origin, once the DB supports it */}
          {lineageSupported && origin === 'split' && (
            <View style={s.card}>
              <View style={s.fieldWrap}>
                <Text style={s.fieldLabel}>الخلية الأم (انقسمت منها هذه الخلية)</Text>
                {siblingHives.length === 0
                  ? <Text style={s.hint}>لا توجد خلايا أخرى في هذا المنحل</Text>
                  : <ChipRow
                      options={siblingHives.map(h => ({ value: h.hive_id, label: `خلية ${h.label}` }))}
                      value={parentHiveId}
                      onChange={setParentHiveId}
                    />
                }
              </View>
            </View>
          )}

          {/* Queen installed */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>تاريخ تنصيب الملكة (اختياري)</Text>
              <DateInput value={queenInstalled} onChange={setQueenInstalled} optional />
            </View>
          </View>

          {/* Queen replacement (session 01: record source + price, no reason needed) */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.sectionLabel}>تبديل الملكة 👑</Text>
              <Text style={s.fieldLabel}>تاريخ التبديل</Text>
              <DateInput value={qrDate} onChange={setQrDate} />
              <Text style={[s.fieldLabel, { marginTop: 12 }]}>مصدر الملكة الجديدة</Text>
              <ChipRow options={QUEEN_SOURCE_OPTIONS} value={qrSource} onChange={setQrSource} />
              <Text style={[s.fieldLabel, { marginTop: 12 }]}>سعر الملكة (ل.س) — 0 إذا تربية ذاتية</Text>
              <TextInput
                style={s.input} value={qrPrice} onChangeText={setQrPrice}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                textAlign="right" keyboardType="decimal-pad"
              />
              <Pressable
                style={[s.qrBtn, (qrSaving || !qrSource) && s.saveBtnDisabled]}
                onPress={recordQueenReplacement}
                disabled={qrSaving || !qrSource}
              >
                {qrSaving
                  ? <ActivityIndicator color={colors.white} />
                  : <Text style={s.qrBtnText}>تسجيل تبديل الملكة</Text>
                }
              </Pressable>
            </View>
          </View>

          {/* Initial costs */}
          <View style={s.card}>
            <View style={s.fieldWrap}>
              <Text style={s.sectionLabel}>التكاليف الأولية</Text>
              {INITIAL_CATEGORIES.map((cat, i) => (
                <View key={cat} style={[s.costRow, i > 0 && s.topBorder]}>
                  <Text style={s.costLabel}>{INITIAL_COST_LABELS[cat]}</Text>
                  <TextInput
                    style={s.costInput}
                    value={costs[cat].amount}
                    onChangeText={v => setCostAmount(cat, v)}
                    placeholder="0"
                    placeholderTextColor={colors.gray[400]}
                    keyboardType="decimal-pad"
                    textAlign="right"
                  />
                </View>
              ))}
            </View>
          </View>

          {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}

          <Pressable style={[s.saveBtn, saving && s.saveBtnDisabled]} onPress={save} disabled={saving}>
            {saving
              ? <ActivityIndicator color={colors.white} />
              : <Text style={s.saveBtnText}>حفظ التعديلات</Text>
            }
          </Pressable>

          <View style={{ height: 32 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

function ChipRow({ options, value, onChange }: {
  options: { value: string; label: string }[]
  value: string | null
  onChange: (v: string | null) => void
}) {
  return (
    <View style={cr.row}>
      {options.map(o => {
        const active = value === o.value
        return (
          <Pressable key={o.value} style={[cr.chip, active && cr.chipActive]}
            onPress={() => onChange(active ? null : o.value)}>
            <Text style={[cr.text, active && cr.textActive]}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const cr = StyleSheet.create({
  row:        { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', marginTop: 8 },
  chip:       { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.gray[100], borderWidth: 1.5, borderColor: 'transparent' },
  chipActive: { backgroundColor: colors.amber[100], borderColor: colors.amber[500] },
  text:       { fontSize: fontSizes.sm, color: colors.gray[500] },
  textActive: { color: colors.amber[600], fontWeight: '700' },
})

const s = StyleSheet.create({
  root:            { flex: 1, backgroundColor: colors.gray[50] },
  center:          { flex: 1, backgroundColor: colors.gray[50], alignItems: 'center', justifyContent: 'center' },
  header:          { backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16,
                     flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:         { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText:     { color: colors.white, fontSize: fontSizes.lg },
  headerTitle:     { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  body:            { padding: 16, gap: 12 },
  card:            { backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 16,
                     borderWidth: 1, borderColor: colors.gray[100] },
  fieldWrap:       { paddingVertical: 14 },
  sectionLabel:    { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right', marginBottom: 4 },
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  input:           { fontSize: fontSizes.base, color: colors.gray[900], textAlign: 'right', paddingVertical: 2 },
  costRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  topBorder:       { borderTopWidth: 1, borderTopColor: colors.gray[100] },
  costLabel:       { fontSize: fontSizes.sm, color: colors.gray[700], flex: 1, textAlign: 'right' },
  costInput:       { fontSize: fontSizes.base, color: colors.gray[900], width: 100, textAlign: 'right',
                     borderBottomWidth: 1, borderBottomColor: colors.gray[200], paddingVertical: 2 },
  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  hint:            { fontSize: fontSizes.sm, color: colors.gray[400], textAlign: 'right', marginTop: 4 },
  qrBtn:           { backgroundColor: colors.gray[900], borderRadius: 12, padding: 12, alignItems: 'center', marginTop: 14 },
  qrBtnText:       { color: colors.white, fontSize: fontSizes.sm, fontWeight: '700' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
