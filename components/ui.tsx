// Shared building blocks of the 2026-12 redesign (prototype v4).
// Rules: big targets (≥ 56–64), dark ink on light ground, colour never alone.
// Layout is RTL (forceRTL in app/_layout.tsx), so 'row' already runs right → left.
import { ReactNode } from 'react'
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ui, uiSize, hiveState } from '../lib/theme'

type IconName = keyof typeof Ionicons.glyphMap

// ─── Header: amber band with a rounded bottom ────────────────────────────────

export function AppHeader({
  title, sub, onBack, right, children, compact,
}: {
  title: string
  sub?: string
  onBack?: () => void
  right?: ReactNode
  children?: ReactNode
  compact?: boolean
}) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[h.wrap, { paddingTop: insets.top + (compact ? 8 : 12) }, compact && h.compact]}>
      <View style={h.row}>
        {onBack && <RoundButton icon="arrow-forward" label="رجوع" onPress={onBack} />}
        <View style={{ flex: 1 }}>
          <Text style={[h.title, compact && { fontSize: 24 }]} numberOfLines={1}>{title}</Text>
          {sub ? <Text style={h.sub}>{sub}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  )
}

export function RoundButton({ icon, label, onPress, dark }: { icon: IconName; label: string; onPress: () => void; dark?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [h.round, dark && { backgroundColor: ui.ink }, pressed && { opacity: 0.7 }]}
      hitSlop={6}
    >
      <Ionicons name={icon} size={26} color={dark ? '#fff' : ui.ink} />
    </Pressable>
  )
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

export function BigButton({
  label, icon, onPress, variant = 'primary', big, disabled, style,
}: {
  label: string
  icon?: IconName
  onPress: () => void
  variant?: 'primary' | 'amber' | 'outline' | 'danger'
  big?: boolean
  disabled?: boolean
  style?: ViewStyle
}) {
  const v = btnVariant[variant]
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [b.btn, { backgroundColor: v.bg, borderColor: v.border, minHeight: big ? uiSize.bigTarget : 68 }, (pressed || disabled) && { opacity: 0.6 }, style]}
    >
      {icon && <Ionicons name={icon} size={big ? 30 : 26} color={v.fg} />}
      <Text style={[b.label, { color: v.fg, fontSize: big ? 24 : 21 }]}>{label}</Text>
    </Pressable>
  )
}
const btnVariant = {
  primary: { bg: ui.ink,  fg: '#fff',  border: ui.ink },
  amber:   { bg: ui.amber, fg: ui.ink, border: ui.amber },
  outline: { bg: ui.card, fg: ui.ink,  border: ui.ink },
  danger:  { bg: ui.card, fg: ui.bad,  border: ui.bad },
}

/** The main "record the inspection" button that sits in the apiary header. */
export function RecordButton({ title, sub, onPress }: { title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [b.rec, pressed && { opacity: 0.85 }]}>
      <View style={b.recMic}><Ionicons name="mic" size={30} color={ui.ink} /></View>
      <View style={{ flex: 1 }}>
        <Text style={b.recTitle}>{title}</Text>
        <Text style={b.recSub}>{sub}</Text>
      </View>
    </Pressable>
  )
}

/** A card-like button for a section of the apiary (visits, harvests …). */
export function SectionButton({ icon, title, sub, onPress }: { icon: IconName; title: string; sub?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [b.sec, pressed && { opacity: 0.75 }]}>
      <View style={b.secIcon}><Ionicons name={icon} size={24} color={ui.ink} /></View>
      <View style={{ flex: 1 }}>
        <Text style={b.secTitle}>{title}</Text>
        {sub ? <Text style={b.secSub}>{sub}</Text> : null}
      </View>
    </Pressable>
  )
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[b.chip, selected && { backgroundColor: ui.ink, borderColor: ui.ink }]}
    >
      <Text style={[b.chipText, selected && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  )
}

export function StatBox({ value, label, selected, danger, onPress }: { value: number | string; label: string; selected?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[b.stat, selected && { borderColor: ui.ink, borderWidth: 4, backgroundColor: ui.tint }]}
    >
      <Text style={[b.statNum, danger && { color: ui.bad }]}>{value}</Text>
      <Text style={b.statLabel}>{label}</Text>
    </Pressable>
  )
}

// ─── Hive tile: number + colour + symbol ─────────────────────────────────────

export function HiveTile({ label, level, late, onPress, onLongPress, size }: {
  label: string; level: number; late?: boolean; onPress: () => void; onLongPress?: () => void; size: number
}) {
  const st = hiveState[level] ?? hiveState[-1]
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`خلية ${label} ${st.label}`}
      style={({ pressed }) => [
        t.tile,
        { width: size, height: 64, backgroundColor: st.bg },
        level === -1 && { borderWidth: 2, borderColor: ui.line, borderStyle: 'dashed' },
        pressed && { opacity: 0.75 },
      ]}
    >
      <Text style={[t.num, { color: st.fg }, level === 0 && { textDecorationLine: 'line-through' }]} numberOfLines={1}>{label}</Text>
      <Text style={[t.mark, { color: st.fg }]}>{st.mark}</Text>
      {late && <View style={t.late} />}
    </Pressable>
  )
}

export function HiveLegend() {
  const order = [1, 2, 3, 4, 0, -1]
  return (
    <View style={t.legend}>
      {order.map(k => (
        <View key={k} style={t.legItem}>
          <View style={[t.legDot, { backgroundColor: hiveState[k].bg }, k === -1 && { borderWidth: 1.5, borderColor: ui.line }]} />
          <Text style={t.legText}>{hiveState[k].label}</Text>
        </View>
      ))}
      <View style={t.legItem}>
        <View style={[t.legDot, { backgroundColor: '#fff', borderWidth: 3, borderColor: ui.ink, borderRadius: 9 }]} />
        <Text style={t.legText}>فحص متأخر</Text>
      </View>
    </View>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[b.card, style]}>{children}</View>
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={b.secHeading}>{children}</Text>
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const h = StyleSheet.create({
  wrap:    { backgroundColor: ui.amber, paddingHorizontal: 16, paddingBottom: 18, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, gap: 12 },
  compact: { paddingBottom: 12, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  row:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title:   { fontSize: uiSize.header, fontWeight: '900', color: ui.ink },
  sub:     { fontSize: 16, fontWeight: '700', color: ui.ink2, marginTop: 2 },
  round:   { width: 56, height: 56, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
})

const b = StyleSheet.create({
  btn:       { borderRadius: 20, borderWidth: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  label:     { fontWeight: '900' },
  rec:       { backgroundColor: ui.ink, borderRadius: 22, minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18 },
  recMic:    { width: 56, height: 56, borderRadius: 28, backgroundColor: ui.amber, alignItems: 'center', justifyContent: 'center' },
  recTitle:  { color: '#fff', fontSize: 22, fontWeight: '900' },
  recSub:    { color: '#fff', opacity: 0.85, fontSize: 15 },
  sec:       { flex: 1, minHeight: 80, backgroundColor: ui.card, borderRadius: 18, borderWidth: 1.5, borderColor: ui.line, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  secIcon:   { width: 46, height: 46, borderRadius: 14, backgroundColor: ui.tint, alignItems: 'center', justifyContent: 'center' },
  secTitle:  { fontSize: 19, fontWeight: '900', color: ui.ink },
  secSub:    { fontSize: 15, fontWeight: '600', color: ui.ink2 },
  chip:      { minHeight: 52, paddingHorizontal: 18, borderRadius: 16, borderWidth: 1.5, borderColor: ui.line, backgroundColor: ui.card, alignItems: 'center', justifyContent: 'center' },
  chipText:  { fontSize: 17, fontWeight: '700', color: ui.ink },
  stat:      { flex: 1, backgroundColor: ui.card, borderRadius: 18, borderWidth: 1.5, borderColor: ui.line, paddingVertical: 12, alignItems: 'center' },
  statNum:   { fontSize: 30, fontWeight: '900', color: ui.ink },
  statLabel: { fontSize: 15, fontWeight: '700', color: ui.ink2 },
  card:      { backgroundColor: ui.card, borderRadius: 22, padding: 16, borderWidth: 1.5, borderColor: 'transparent', elevation: 2, shadowColor: '#7c4a0a', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  secHeading:{ fontSize: 22, fontWeight: '900', color: ui.ink },
})

const t = StyleSheet.create({
  tile:    { borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  num:     { fontSize: 22, fontWeight: '900' },
  mark:    { fontSize: 14, fontWeight: '800', marginTop: 1 },
  late:    { position: 'absolute', top: 5, right: 5, width: 12, height: 12, borderRadius: 6, backgroundColor: '#fff', borderWidth: 3, borderColor: ui.ink },
  legend:  { flexDirection: 'row', flexWrap: 'wrap', gap: 12, rowGap: 6 },
  legItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legDot:  { width: 18, height: 18, borderRadius: 6 },
  legText: { fontSize: 15, fontWeight: '700', color: ui.ink },
})
