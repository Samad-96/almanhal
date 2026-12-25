import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { byLabel } from '../../../../lib/attention'
import { formatDateAr } from '../../../../lib/dates'
import { STORES, STRENGTH } from '../../../../lib/records'
import { supabase } from '../../../../lib/supabase'
import { kit } from '../../../../lib/theme'
import { Card, k, T, Tip } from '../../../../components/kit'
import { LoadProblem, ScreenHead } from '../../../../components/RecordList'

// F1 (feedback session 01): estimate each hive's share of an apiary harvest from
// the last pre-harvest inspection. Agreed kg semantics for honey_stores:
//   ممتلئة (full) = 10–15 kg → midpoint 12.5
//   متوسطة (partial) = 6–10 kg → midpoint 8
//   منخفضة (low) = < 6 kg → 3
//   فارغة (empty) = 0
// Colony strength nudges the weight up/down (assumption, revisit after first real harvest).
const STORES_WEIGHT: Record<string, number> = { full: 12.5, partial: 8, low: 3, empty: 0 }
const STRENGTH_FACTOR: Record<string, number> = { strong: 1.2, medium: 1.0, weak: 0.8 }

interface Share { hive_id: string; label: string; detail: string; kg: number | null }

export default function HarvestEstimate() {
  const bottom = useSafeAreaInsets().bottom
  const { id, harvestId } = useLocalSearchParams<{ id: string; harvestId: string }>()
  const [data,  setData]  = useState<{ date: string; kg: number; shares: Share[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setError(null)
    const harvest = await supabase.from('harvests').select('harvest_date, kg_total').eq('harvest_id', harvestId).single()
    if (harvest.error) { setError(harvest.error.message); return }
    const { harvest_date: date, kg_total } = harvest.data
    const [hives, inspections] = await Promise.all([
      supabase.from('hives').select('hive_id, label').eq('apiary_id', id).eq('status', 'active'),
      supabase.from('inspections').select('hive_id, check_date, honey_stores, population_strength').eq('apiary_id', id)
        .lte('check_date', date).order('check_date', { ascending: false }),
    ])
    const err = hives.error ?? inspections.error
    if (err) { setError(err.message); return }

    // last pre-harvest inspection per hive
    const last = new Map<string, any>()
    for (const i of inspections.data ?? []) if (!last.has(i.hive_id)) last.set(i.hive_id, i)
    const weighted = (hives.data ?? []).map(h => {
      const i = last.get(h.hive_id)
      const base = i?.honey_stores != null ? STORES_WEIGHT[i.honey_stores] ?? null : null
      return { ...h, i, weight: base == null ? null : base * (STRENGTH_FACTOR[i.population_strength ?? ''] ?? 1) }
    })
    const total = weighted.reduce((t, w) => t + (w.weight ?? 0), 0)
    const shares = weighted.map(({ hive_id, label, i, weight }): Share => ({
      hive_id, label: String(label), kg: weight != null && total > 0 ? Number(kg_total) * weight / total : null,
      detail: i ? [i.honey_stores && `عسل ${STORES[i.honey_stores]}`, i.population_strength && STRENGTH[i.population_strength], formatDateAr(i.check_date, 'dayMonth')].filter(Boolean).join(' · ') : 'لا فحص قبل الحصاد',
    })).sort((a, b) => (b.kg ?? -1) - (a.kg ?? -1) || byLabel(a as any, b as any))
    setData({ date, kg: Number(kg_total), shares })
  }
  useEffect(() => { load() }, [])

  return (
    <View style={k.screen}>
      <StatusBar style="light" />
      <ScreenHead title="تقدير لكل خلية" sub={data ? `${data.kg.toLocaleString('en-US')} كغ · ${formatDateAr(data.date)}` : undefined} />
      <ScrollView contentContainerStyle={[k.body, { paddingBottom: 30 + bottom }]}>
        {error && <LoadProblem message={error} onRetry={load} />}
        {!data && !error && <ActivityIndicator color={kit.honey} size="large" style={{ marginTop: 40 }} />}
        {data && !error && (
          <>
            <Tip>تقدير فقط: حسب مخزون العسل وقوة الخلية في آخر فحص قبل الحصاد.</Tip>
            {data.shares.length === 0 && <Tip>لا خلايا نشطة هنا.</Tip>}
            {data.shares.map(x => (
              <Card key={x.hive_id} style={[k.row, { minHeight: 72 }]}>
                <View style={[k.icon, { width: 'auto', minWidth: 54, paddingHorizontal: 6 }]}><T w="bold" size={19} lines={1}>{x.label}</T></View>
                <T size={16} color={kit.ink2} style={{ flex: 1 }}>{x.detail}</T>
                <T w="bold">{x.kg == null ? '–' : `${x.kg.toFixed(1)} كغ`}</T>
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  )
}
