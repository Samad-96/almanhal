import { useState } from 'react'
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { useAuth } from '../../../../contexts/AuthContext'
import { colors, fontSizes, hiveOriginCls } from '../../../../lib/theme'
import { DateInput } from '../../../../components/DateInput'

// ─── Types ────────────────────────────────────────────────────────────────────

type Origin = 'swarm' | 'bought' | 'split' | 'unknown'

const ORIGINS: { value: Origin; label: string }[] = [
  { value: 'swarm',   label: 'طرد'      },
  { value: 'bought',  label: 'مشترى'    },
  { value: 'split',   label: 'تقسيم'    },
  { value: 'unknown', label: 'غير محدد' },
]

function todayISO() { return new Date().toISOString().split('T')[0] }

// ─── Component ────────────────────────────────────────────────────────────────

export default function AddHive() {
  const router         = useRouter()
  const { id }         = useLocalSearchParams<{ id: string }>()
  const { session }    = useAuth()

  // Basic info
  const [label,          setLabel]          = useState('')
  const [origin,         setOrigin]         = useState<Origin>('unknown')
  const [queenInstalled, setQueenInstalled] = useState('')

  // Initial costs (optional)
  const [queenCost,     setQueenCost]     = useState('')
  const [swarmCost,     setSwarmCost]     = useState('')
  const [boxCost,       setBoxCost]       = useState('')
  const [framesWaxCost, setFramesWaxCost] = useState('')
  const [toolsCost,     setToolsCost]     = useState('')

  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState<string | null>(null)

  async function save() {
    if (!label.trim()) { setError('رقم أو اسم الخلية مطلوب'); return }
    setSaving(true)
    setError(null)

    // 1. Insert hive
    const { data: hiveData, error: hiveErr } = await supabase
      .from('hives')
      .insert({
        user_id:         session!.user.id,
        apiary_id:       id,
        label:           label.trim(),
        origin,
        status:          'active',
        queen_installed: queenInstalled || null,
      })
      .select('hive_id, apiary_id')
      .single()

    if (hiveErr) { setError(hiveErr.message); setSaving(false); return }

    // 2. Insert initial costs if any were filled
    const today = todayISO()
    const costRows: {
      user_id: string; hive_id: string; apiary_id: string | null;
      expense_date: string; category: string; amount: number
    }[] = []

    const base = {
      user_id:      session!.user.id,
      hive_id:      hiveData.hive_id,
      apiary_id:    hiveData.apiary_id ?? null,
      expense_date: today,
    }

    if (queenCost.trim())     costRows.push({ ...base, category: 'queen',      amount: parseFloat(queenCost) })
    if (swarmCost.trim())     costRows.push({ ...base, category: 'swarm_buy',  amount: parseFloat(swarmCost) })
    if (boxCost.trim())       costRows.push({ ...base, category: 'box',        amount: parseFloat(boxCost) })
    if (framesWaxCost.trim()) costRows.push({ ...base, category: 'frames_wax', amount: parseFloat(framesWaxCost) })
    if (toolsCost.trim())     costRows.push({ ...base, category: 'tools',      amount: parseFloat(toolsCost) })

    if (costRows.length > 0) {
      const { error: costErr } = await supabase.from('hive_expenses').insert(costRows)
      if (costErr) { setError(costErr.message); setSaving(false); return }
    }

    router.back()
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={s.root}>

        {/* Header */}
        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <Text style={s.headerTitle}>خلية جديدة</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">

          {/* Label */}
          <View style={s.card}>
            <Text style={s.fieldLabel}>رقم أو اسم الخلية *</Text>
            <TextInput
              style={s.input}
              value={label}
              onChangeText={setLabel}
              placeholder="مثال: A1  أو  خلية 1"
              placeholderTextColor={colors.gray[400]}
              textAlign="right"
              autoFocus
            />
          </View>

          {/* Origin selector */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>أصل الخلية</Text>
            <View style={s.chipRow}>
              {ORIGINS.map(o => {
                const active = origin === o.value
                const cls    = hiveOriginCls[o.value]
                return (
                  <Pressable
                    key={o.value}
                    style={[
                      s.chip,
                      active && { backgroundColor: cls.bg, borderColor: cls.text },
                    ]}
                    onPress={() => setOrigin(o.value)}
                  >
                    <Text style={[s.chipText, active && { color: cls.text, fontWeight: '700' }]}>
                      {o.label}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>

          {/* Queen installation date */}
          <View style={s.card}>
            <Text style={s.fieldLabel}>تاريخ تنصيب الملكة (اختياري)</Text>
            <DateInput value={queenInstalled} onChange={setQueenInstalled} optional />
          </View>

          {/* Initial costs */}
          <View style={s.card}>
            <Text style={s.sectionLabel}>التكاليف الأولية (اختياري)</Text>

            <View style={s.costRow}>
              <Text style={s.costLabel}>ملكة 👑</Text>
              <TextInput
                style={s.costInput} value={queenCost} onChangeText={setQueenCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad" textAlign="right"
              />
            </View>

            <View style={[s.costRow, s.topBorder]}>
              <Text style={s.costLabel}>طرد / نواة 🐝</Text>
              <TextInput
                style={s.costInput} value={swarmCost} onChangeText={setSwarmCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad" textAlign="right"
              />
            </View>

            <View style={[s.costRow, s.topBorder]}>
              <Text style={s.costLabel}>صندوق الخلية 📦</Text>
              <TextInput
                style={s.costInput} value={boxCost} onChangeText={setBoxCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad" textAlign="right"
              />
            </View>

            <View style={[s.costRow, s.topBorder]}>
              <Text style={s.costLabel}>إطارات وشمع 🖼️</Text>
              <TextInput
                style={s.costInput} value={framesWaxCost} onChangeText={setFramesWaxCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad" textAlign="right"
              />
            </View>

            <View style={[s.costRow, s.topBorder]}>
              <Text style={s.costLabel}>أدوات 🔧</Text>
              <TextInput
                style={s.costInput} value={toolsCost} onChangeText={setToolsCost}
                placeholder="0" placeholderTextColor={colors.gray[400]}
                keyboardType="decimal-pad" textAlign="right"
              />
            </View>
          </View>

          {error && (
            <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Pressable
            style={[s.saveBtn, saving && s.saveBtnDisabled]}
            onPress={save}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator color={colors.white} />
              : <Text style={s.saveBtnText}>حفظ الخلية</Text>
            }
          </Pressable>

          <View style={{ height: 32 }} />

        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  root:            { flex: 1, backgroundColor: colors.gray[50] },

  // Header
  header:          {
    backgroundColor: colors.gray[900],
    paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn:         { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText:     { color: colors.white, fontSize: fontSizes.lg },
  headerTitle:     { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },

  // Body
  body:            { padding: 16, gap: 16 },
  card:            {
    backgroundColor: colors.white,
    borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[100],
  },
  fieldLabel:      { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginBottom: 8 },
  input:           {
    fontSize: fontSizes.base, color: colors.gray[900],
    textAlign: 'right', paddingVertical: 4,
    borderBottomWidth: 1, borderBottomColor: colors.gray[100],
  },
  sectionLabel:    { fontSize: fontSizes.sm, color: colors.gray[500], textAlign: 'right', marginBottom: 12 },
  chipRow:         { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' },
  chip:            {
    paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.gray[100],
    borderWidth: 1.5, borderColor: 'transparent',
  },
  chipText:        { fontSize: fontSizes.sm, color: colors.gray[500] },

  // Cost rows
  costRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  topBorder:       { borderTopWidth: 1, borderTopColor: colors.gray[100] },
  costLabel:       { fontSize: fontSizes.sm, color: colors.gray[700], flex: 1, textAlign: 'right' },
  costInput:       {
    fontSize: fontSizes.base, color: colors.gray[900],
    width: 100, textAlign: 'right',
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
    paddingVertical: 2,
  },

  errorBox:        { backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:       { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },
  saveBtn:         { backgroundColor: colors.amber[500], borderRadius: 14, padding: 16, alignItems: 'center' },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText:     { color: colors.white, fontSize: fontSizes.base, fontWeight: '700' },
})
