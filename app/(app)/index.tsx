import { useCallback, useState } from 'react'
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, Pressable, Alert,
} from 'react-native'
import { useRouter, useFocusEffect } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { colors, fontSizes } from '../../lib/theme'

// ─── Types ────────────────────────────────────────────────────────────────────

interface ApiaryRow {
  apiary_id:    string
  name:         string
  region:       string | null
  target_flora: string | null
  hive_count:   number
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ApiariesList() {
  const router = useRouter()
  const { profile, signOut } = useAuth()
  const [apiaries,   setApiaries]   = useState<ApiaryRow[]>([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useFocusEffect(useCallback(() => { fetchApiaries() }, []))

  async function fetchApiaries() {
    setLoading(true)
    const { data, error } = await supabase
      .from('apiaries')
      .select('apiary_id, name, region, target_flora, hives(count)')
      .order('name')

    if (error) { setError(error.message); setLoading(false); return }

    const rows: ApiaryRow[] = (data ?? []).map((a: any) => ({
      apiary_id:    a.apiary_id,
      name:         a.name,
      region:       a.region,
      target_flora: a.target_flora,
      hive_count:   a.hives?.[0]?.count ?? 0,
    }))
    setApiaries(rows)
    setLoading(false)
  }

  function confirmDelete(item: ApiaryRow) {
    Alert.alert(
      'حذف المنحل',
      `هل تريد حذف "${item.name}" وجميع خلاياه؟ لا يمكن التراجع عن هذا الإجراء.`,
      [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'حذف', style: 'destructive', onPress: () => deleteApiary(item.apiary_id) },
      ],
    )
  }

  async function deleteApiary(apiaryId: string) {
    setDeletingId(apiaryId)
    await supabase.from('inspections').delete().in(
      'hive_id',
      (await supabase.from('hives').select('hive_id').eq('apiary_id', apiaryId)).data?.map((h: any) => h.hive_id) ?? [],
    )
    await supabase.from('hives').delete().eq('apiary_id', apiaryId)
    const { error: err } = await supabase.from('apiaries').delete().eq('apiary_id', apiaryId)
    if (err) {
      setDeletingId(null)
      Alert.alert('خطأ', err.message)
      return
    }
    setApiaries(prev => prev.filter(a => a.apiary_id !== apiaryId))
    setDeletingId(null)
  }

  return (
    <View style={s.root}>

      {/* Header */}
      <View style={s.header}>
        <View style={s.headerContent}>
          <View style={s.headerLeft}>
            <Pressable onPress={signOut} style={s.iconBtn}>
              <Text style={s.iconBtnText}>خروج</Text>
            </Pressable>
            {profile?.name && <Text style={s.userName}>{profile.name}</Text>}
          </View>
          <Text style={s.headerTitle}>المناحل 🐝</Text>
          <View style={s.headerRight}>
            <Pressable
              style={s.iconCircleBtn}
              onPress={() => router.push('/(app)/cost-per-kg')}
            >
              <Text style={s.iconCircleBtnText}>📊</Text>
            </Pressable>
            <Pressable
              style={s.addBtn}
              onPress={() => router.push('/(app)/apiary/add')}
            >
              <Text style={s.addBtnText}>＋</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Content */}
      {loading && (
        <View style={s.center}>
          <ActivityIndicator color={colors.amber[500]} size="large" />
        </View>
      )}
      {error && (
        <View style={s.errorBox}>
          <Text style={s.errorText}>خطأ: {error}</Text>
        </View>
      )}
      {!loading && !error && apiaries.length === 0 && (
        <View style={s.center}>
          <Text style={s.emptyEmoji}>🌿</Text>
          <Text style={s.emptyTitle}>لا توجد مناحل بعد</Text>
          <Text style={s.emptyHint}>اضغط + لإضافة أول منحل</Text>
        </View>
      )}

      <FlatList
        data={apiaries}
        keyExtractor={item => item.apiary_id}
        contentContainerStyle={s.list}
        renderItem={({ item }) => {
          const isDeleting = deletingId === item.apiary_id
          return (
            <TouchableOpacity
              style={[s.card, isDeleting && s.cardDeleting]}
              onPress={() => !isDeleting && router.push(`/(app)/apiary/${item.apiary_id}`)}
              activeOpacity={0.75}
            >
              {/* Delete button — top-right corner */}
              <Pressable
                style={s.deleteBtn}
                onPress={() => confirmDelete(item)}
                hitSlop={8}
              >
                {isDeleting
                  ? <ActivityIndicator size="small" color={colors.red[500]} />
                  : <Text style={s.deleteBtnText}>🗑️</Text>
                }
              </Pressable>

              {/* Edit apiary button */}
              <Pressable
                style={s.editBtn}
                onPress={() => router.push(`/(app)/apiary/${item.apiary_id}/edit`)}
                hitSlop={8}
              >
                <Text style={s.editBtnText}>✏️</Text>
              </Pressable>

              {/* Card content */}
              <View style={s.cardBody}>
                <Text style={s.cardName}>{item.name}</Text>
                <View style={s.cardMeta}>
                  {item.region && (
                    <Text style={s.cardMetaText}>📍 {item.region}</Text>
                  )}
                  {item.target_flora && (
                    <Text style={s.cardMetaText}>🌸 {item.target_flora}</Text>
                  )}
                </View>
              </View>

              {/* Hive count badge */}
              <View style={s.hiveBadge}>
                <Text style={s.hiveBadgeNumber}>{item.hive_count}</Text>
                <Text style={s.hiveBadgeLabel}>خلية</Text>
              </View>
            </TouchableOpacity>
          )
        }}
      />

    </View>
  )
}

const s = StyleSheet.create({
  root:             { flex: 1, backgroundColor: colors.gray[50] },

  // Header
  header:           { backgroundColor: colors.gray[900], paddingTop: 56, paddingBottom: 16, paddingHorizontal: 16 },
  headerContent:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle:      { fontSize: fontSizes.xl, fontWeight: '800', color: colors.white },
  iconBtn:          { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  iconBtnText:      { color: colors.gray[400], fontSize: fontSizes.xs },
  userName:         { color: colors.gray[400], fontSize: fontSizes.xs },
  headerRight:      { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircleBtn:    { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.gray[700], alignItems: 'center', justifyContent: 'center' },
  iconCircleBtnText:{ fontSize: 18 },
  addBtn:           { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.amber[500], alignItems: 'center', justifyContent: 'center' },
  addBtnText:       { color: colors.white, fontSize: 22, lineHeight: 28, fontWeight: '300' },

  // States
  center:           { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  emptyEmoji:       { fontSize: 52, marginBottom: 12 },
  emptyTitle:       { fontSize: fontSizes.base, color: colors.gray[500], marginBottom: 4 },
  emptyHint:        { fontSize: fontSizes.sm, color: colors.gray[400] },
  errorBox:         { margin: 16, backgroundColor: colors.red[50], borderRadius: 12, padding: 14 },
  errorText:        { color: colors.red[600], fontSize: fontSizes.sm, textAlign: 'center' },

  // List
  list:             { padding: 16, gap: 12 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    paddingTop: 28,               // extra top space for the delete button
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.gray[100],
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  cardDeleting:     { opacity: 0.5, borderColor: colors.red[100] },

  // Delete button
  deleteBtn: {
    position: 'absolute',
    top: 8,
    left: 10,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.red[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText:    { fontSize: 13, lineHeight: 16 },
  editBtn: {
    position: 'absolute',
    top: 8,
    left: 40,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.amber[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnText: { fontSize: 13, lineHeight: 16 },

  cardBody:         { flex: 1 },
  cardName:         { fontSize: fontSizes.base, fontWeight: '700', color: colors.gray[900], textAlign: 'right', marginBottom: 4 },
  cardMeta:         { flexDirection: 'row', gap: 12, justifyContent: 'flex-end' },
  cardMetaText:     { fontSize: fontSizes.xs, color: colors.gray[500] },
  hiveBadge:        { alignItems: 'center', backgroundColor: colors.amber[100], borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginRight: 12 },
  hiveBadgeNumber:  { fontSize: fontSizes.xl, fontWeight: '800', color: colors.amber[600] },
  hiveBadgeLabel:   { fontSize: fontSizes.xs, color: colors.amber[600] },
})
