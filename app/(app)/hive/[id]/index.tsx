import { useCallback, useState } from 'react'
import {
  View, Text, SectionList, TouchableOpacity,
  StyleSheet, ActivityIndicator, Pressable, Alert,
} from 'react-native'
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router'
import { supabase } from '../../../../lib/supabase'
import { colors, fontSizes, hiveStatusCls, hiveOriginCls } from '../../../../lib/theme'
import { formatDateAr } from '../../../../lib/dates'

// ─── Types ────────────────────────────────────────────────────────────────────

interface HiveInfo {
  label:           string
  status:          string
  origin:          string
  queen_installed: string | null
  apiary_id:       string | null
}

interface InspectionRow {
  inspection_id:       string
  check_date:          string
  overall_health:      number | null
  queen_seen:          boolean | null
  population_strength: string | null
  notes:               string | null
  apiary_id:           string | null
  apiaries:            { name: string; season_start: string | null; season_end: string | null } | null
}

interface InspSection {
  title:     string
  subtitle:  string | null
  isCurrent: boolean
  data:      InspectionRow[]
}

// 4-level scale since session 01; legacy 1 shown as ضعيفة
const HEALTH_LABEL: Record<number, { label: string; color: string }> = {
  1: { label: 'ضعيفة',  color: colors.red[600]   },
  2: { label: 'ضعيفة',  color: colors.red[500]   },
  3: { label: 'وسط',    color: colors.amber[500] },
  4: { label: 'جيدة',   color: colors.green[600] },
  5: { label: 'ممتازة', color: colors.green[700] },
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function strengthLabel(v: string) {
  return v === 'strong' ? 'قوية' : v === 'medium' ? 'متوسطة' : 'ضعيفة'
}

function formatPeriod(start?: string | null, end?: string | null): string | null {
  if (!start && !end) return null
  const s = start ? formatDateAr(start, 'monthYear') : '?'
  const e = end   ? formatDateAr(end, 'monthYear')   : 'الآن'
  return `${s} ← ${e}`
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function HiveDetail() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [hive,     setHive]     = useState<HiveInfo | null>(null)
  const [sections, setSections] = useState<InspSection[]>([])
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState<string | null>(null)

  useFocusEffect(useCallback(() => { if (id) fetchData() }, [id]))

  async function fetchData() {
    setLoading(true)

    const [hiveRes, inspRes] = await Promise.all([
      supabase
        .from('hives')
        .select('label, status, origin, queen_installed, apiary_id')
        .eq('hive_id', id)
        .single(),
      supabase
        .from('inspections')
        .select('inspection_id, check_date, overall_health, queen_seen, population_strength, notes, apiary_id, apiaries(name, season_start, season_end)')
        .eq('hive_id', id)
        .order('check_date', { ascending: false }),
    ])

    if (hiveRes.error) { setError(hiveRes.error.message); setLoading(false); return }
    setHive(hiveRes.data)

    // ── Group inspections by apiary_id ──
    const allInspections: InspectionRow[] = (inspRes.data ?? []) as any
    const currentApiaryId = hiveRes.data.apiary_id

    const groupMap = new Map<string, InspectionRow[]>()
    const unknownGroup: InspectionRow[] = []

    for (const insp of allInspections) {
      if (!insp.apiary_id) {
        unknownGroup.push(insp)
      } else {
        if (!groupMap.has(insp.apiary_id)) groupMap.set(insp.apiary_id, [])
        groupMap.get(insp.apiary_id)!.push(insp)
      }
    }

    const built: InspSection[] = []

    // Current apiary first (with green "نشط" pill)
    if (currentApiaryId && groupMap.has(currentApiaryId)) {
      const group = groupMap.get(currentApiaryId)!
      const ap = group[0].apiaries
      built.push({
        title:     ap?.name ?? 'المنحل الحالي',
        subtitle:  formatPeriod(ap?.season_start, ap?.season_end),
        isCurrent: true,
        data:      group,
      })
      groupMap.delete(currentApiaryId)
    }

    // Past apiaries (most recent inspection date first)
    const pastGroups = Array.from(groupMap.values()).sort(
      (a, b) => b[0].check_date.localeCompare(a[0].check_date)
    )
    for (const group of pastGroups) {
      const ap = group[0].apiaries
      built.push({
        title:     ap?.name ?? 'منحل غير معروف',
        subtitle:  formatPeriod(ap?.season_start, ap?.season_end),
        isCurrent: false,
        data:      group,
      })
    }

    // Inspections with no apiary_id (before backfill)
    if (unknownGroup.length > 0) {
      built.push({
        title:     'فحوصات قديمة',
        subtitle:  'منحل غير محدد',
        isCurrent: false,
        data:      unknownGroup,
      })
    }

    setSections(built)
    setLoading(false)
  }

  const totalInspections = sections.reduce((sum, sec) => sum + sec.data.length, 0)

  return (
    <View style={s.root}>

      {/* Header */}
      <View style={s.header}>
        <View style={s.headerRow}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backBtnText}>→</Text>
          </Pressable>
          <View style={s.headerCenter}>
            <Text style={s.headerTitle}>
              {hive ? `خلية ${hive.label}` : '...'}
            </Text>
            {hive && (
              <View style={s.badgeRow}>
                {(() => {
                  const st = hiveStatusCls[hive.status] ?? hiveStatusCls['active']
                  const or = hiveOriginCls[hive.origin] ?? hiveOriginCls['unknown']
                  return (
                    <>
                      <View style={[s.badge, { backgroundColor: st.bg }]}>
                        <Text style={[s.badgeText, { color: st.text }]}>{st.label}</Text>
                      </View>
                      <View style={[s.badge, { backgroundColor: or.bg }]}>
                        <Text style={[s.badgeText, { color: or.text }]}>{or.label}</Text>
                      </View>
                    </>
                  )
                })()}
              </View>
            )}
          </View>
          <View style={s.headerActions}>
            <Pressable style={s.actionBtn} onPress={() => router.push(`/(app)/hive/${id}/treatments`)}>
              <Text style={s.actionBtnText}>💊</Text>
            </Pressable>
            <Pressable style={s.actionBtn} onPress={() => router.push(`/(app)/hive/${id}/expenses`)}>
              <Text style={s.actionBtnText}>💰</Text>
            </Pressable>
            <Pressable style={s.actionBtn} onPress={() => router.push(`/(app)/hive/${id}/add-inspection`)}>
              <Text style={s.actionBtnText}>🩺</Text>
            </Pressable>
            <Pressable style={s.actionBtn} onPress={() => router.push(`/(app)/hive/${id}/edit`)}>
              <Text style={s.actionBtnText}>✏️</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {loading && <View style={s.center}><ActivityIndicator color={colors.amber[500]} size="large" /></View>}
      {error   && <View style={s.errorBox}><Text style={s.errorText}>خطأ: {error}</Text></View>}

      {!loading && !error && totalInspections === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>📋</Text>
          <Text style={s.emptyTitle}>لا توجد فحوصات بعد</Text>
          <Text style={s.emptyHint}>اضغط 🩺 لإضافة أول فحص</Text>
        </View>
      )}

      <SectionList
        sections={sections}
        keyExtractor={item => item.inspection_id}
        contentContainerStyle={s.list}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <>
            {/* strong divider before the first non-current section (session 02 feedback) */}
            {!section.isCurrent && section === sections.find(sec => !sec.isCurrent) && (
              <View style={s.pastDivider}>
                <View style={s.pastDividerLine} />
                <Text style={s.pastDividerText}>سجلات سابقة 📜</Text>
                <View style={s.pastDividerLine} />
              </View>
            )}
            <View style={[s.sectionHeader, !section.isCurrent && s.sectionHeaderPast]}>
              <View style={s.sectionHeaderText}>
                <Text style={[s.sectionTitle, section.isCurrent && s.sectionTitleCurrent]}>
                  {section.title}
                </Text>
                {section.subtitle && (
                  <Text style={s.sectionSubtitle}>{section.subtitle}</Text>
                )}
              </View>
              {section.isCurrent && (
                <View style={s.activePill}>
                  <Text style={s.activePillText}>المنحل الحالي</Text>
                </View>
              )}
            </View>
          </>
        )}
        renderItem={({ item }) => {
          const dateStr = formatDateAr(item.check_date)
          const health = item.overall_health ? HEALTH_LABEL[item.overall_health] : null

          return (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.75}
              onPress={() => router.push(`/(app)/hive/${id}/edit-inspection?inspectionId=${item.inspection_id}`)}
            >
              <View style={s.cardTop}>
                <Text style={s.cardDate}>{dateStr}</Text>
                {health && (
                  <View style={[s.healthBadge, { backgroundColor: health.color + '22' }]}>
                    <Text style={[s.healthText, { color: health.color }]}>{health.label}</Text>
                  </View>
                )}
              </View>

              <View style={s.cardMeta}>
                {item.queen_seen != null && (
                  <Text style={s.metaItem}>
                    {item.queen_seen ? '👑 الملكة موجودة' : '👑 الملكة غائبة'}
                  </Text>
                )}
                {item.population_strength && (
                  <Text style={s.metaItem}>👥 {strengthLabel(item.population_strength)}</Text>
                )}
              </View>

              {item.notes ? (
                <Text style={s.notes} numberOfLines={2}>{item.notes}</Text>
              ) : null}
            </TouchableOpacity>
          )
        }}
      />

    </View>
  )
}

const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: colors.gray[50] },

  // Header
  header:      { backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 12, paddingHorizontal: 16 },
  headerRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:     { padding: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  backBtnText: { color: colors.white, fontSize: fontSizes.lg },
  headerCenter:{ flex: 1, alignItems: 'center', gap: 6 },
  headerTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.white },
  badgeRow:    { flexDirection: 'row', gap: 6 },
  badge:       { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText:   { fontSize: fontSizes.xs, fontWeight: '600' },
  headerActions:   { flexDirection: 'row', gap: 6 },
  actionBtn:       { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  actionBtnText:   { fontSize: 18 },

  // States
  center:      { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyEmoji:  { fontSize: 52, marginBottom: 12 },
  emptyTitle:  { fontSize: fontSizes.base, color: colors.gray[500], marginBottom: 4 },
  emptyHint:   { fontSize: fontSizes.sm, color: colors.gray[400] },
  errorBox:    { margin: 16, backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:   { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },

  // List
  list:        { padding: 16, paddingBottom: 32 },

  // Section headers
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
    paddingVertical: 10, paddingHorizontal: 2, gap: 8, marginBottom: 6,
  },
  sectionHeaderPast: { marginTop: 4 },
  sectionHeaderText: { alignItems: 'flex-end', flex: 1 },
  sectionTitle:      { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[400] },
  sectionTitleCurrent: { color: colors.amber[600] },
  pastDivider:     { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, marginBottom: 8 },
  pastDividerLine: { flex: 1, height: 1.5, backgroundColor: colors.gray[200] },
  pastDividerText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[500] },
  sectionSubtitle:   { fontSize: fontSizes.xs, color: colors.gray[400], marginTop: 2 },
  activePill: {
    backgroundColor: colors.green[100], borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  activePillText: { fontSize: fontSizes.xs, color: colors.green[700], fontWeight: '700' },

  // Cards
  card: {
    backgroundColor: colors.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.gray[100],
    shadowColor: colors.black, shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
    marginBottom: 8,
  },
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardDate:    { fontSize: fontSizes.sm, fontWeight: '700', color: colors.gray[800] },
  healthBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  healthText:  { fontSize: fontSizes.xs, fontWeight: '700' },
  cardMeta:    { flexDirection: 'row', gap: 12, justifyContent: 'flex-end', marginBottom: 4 },
  metaItem:    { fontSize: fontSizes.xs, color: colors.gray[500] },
  notes:       { fontSize: fontSizes.xs, color: colors.gray[500], textAlign: 'right', marginTop: 4 },
})
