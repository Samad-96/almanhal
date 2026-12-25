// All hives of a place as a honeycomb. Healthy hives stay quiet, problems stand out.
import { memo } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Svg, { Polygon } from 'react-native-svg'
import { type Hive, reasons, stateOf } from '../lib/attention'
import { hiveLook } from '../lib/theme'
import { T } from './kit'

const PER_ROW = 5
const GAP = 5

const Cell = memo(function Cell({ hive, w, dim, picked, onPress }: { hive: Hive; w: number; dim: boolean; picked: boolean; onPress: (h: Hive) => void }) {
  const look = hiveLook[stateOf(hive)]
  const h = Math.round(w * 1.13)
  return (
    <Pressable onPress={() => onPress(hive)} accessibilityRole="button"
      accessibilityLabel={`خلية ${hive.label}، ${reasons(hive).join('، ') || look.label}`}
      style={({ pressed }) => ({ width: w, height: h, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : dim ? 0.22 : 1 })}>
      <Svg width={w} height={h} style={{ position: 'absolute' }} pointerEvents="none">
        <Polygon points={`${w / 2},1 ${w - 1},${h / 4} ${w - 1},${h * 0.75} ${w / 2},${h - 1} 1,${h * 0.75} 1,${h / 4}`}
          fill={look.bg} stroke={picked ? '#111310' : look.bg === '#FFFFFF' ? '#E3E0D4' : look.bg} strokeWidth={picked ? 5 : 1.5} strokeLinejoin="round" />
      </Svg>
      <T w="bold" size={hive.label.length > 3 ? 14 : 18} color={look.fg} lines={1} style={{ lineHeight: 23 }}>{hive.label}</T>
      <Ionicons name={look.mark} size={17} color={look.fg} />
    </Pressable>
  )
})

/** `rows` = as the hives really stand, top row first. Without it they are simply listed five per row. */
export function Honeycomb({ hives, rows, width, dim, picked, onPress }: {
  hives: Hive[]; rows?: (Hive | null)[][]; width: number; dim?: (h: Hive) => boolean; picked?: string | null; onPress: (h: Hive) => void
}) {
  const lines: (Hive | null)[][] = rows ?? []
  if (!rows) for (let i = 0; i < hives.length; i += PER_ROW) lines.push(hives.slice(i, i + PER_ROW))
  const longest = Math.max(PER_ROW, ...lines.map(l => l.length))
  // Never smaller than a gloved finger can hit: long rows scroll sideways instead
  const w = Math.max(56, Math.floor((width - longest * GAP) / (longest + 0.5)))
  const total = (w + GAP) * longest + w / 2
  const comb = (
    <View style={{ paddingBottom: Math.round(w * 0.24), width: Math.max(width, total) }}>
      {lines.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP - Math.round(w * 0.283), marginStart: i % 2 ? (w + GAP) / 2 : 0 }}>
          {r.map((h, n) => h === null ? <View key={n} style={{ width: w, height: Math.round(w * 1.13) }} /> : <Cell key={h.hive_id} hive={h} w={w} dim={!!dim?.(h)} picked={picked === h.hive_id} onPress={onPress} />)}
        </View>
      ))}
    </View>
  )
  return total > width + 1 ? <ScrollView horizontal showsHorizontalScrollIndicator>{comb}</ScrollView> : comb
}
