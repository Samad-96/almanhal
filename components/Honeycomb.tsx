// All hives of a place as a honeycomb. Healthy hives stay quiet, problems stand out.
import { memo } from 'react'
import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Svg, { Polygon } from 'react-native-svg'
import { type Hive, reasons, stateOf } from '../lib/attention'
import { hiveLook } from '../lib/theme'
import { T } from './kit'

const PER_ROW = 5
const GAP = 5

const Cell = memo(function Cell({ hive, w, onPress }: { hive: Hive; w: number; onPress: (h: Hive) => void }) {
  const look = hiveLook[stateOf(hive)]
  const h = Math.round(w * 1.13)
  return (
    <Pressable onPress={() => onPress(hive)} accessibilityRole="button"
      accessibilityLabel={`خلية ${hive.label}، ${reasons(hive).join('، ') || look.label}`}
      style={({ pressed }) => ({ width: w, height: h, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Svg width={w} height={h} style={{ position: 'absolute' }} pointerEvents="none">
        <Polygon points={`${w / 2},1 ${w - 1},${h / 4} ${w - 1},${h * 0.75} ${w / 2},${h - 1} 1,${h * 0.75} 1,${h / 4}`}
          fill={look.bg} stroke={look.bg === '#FFFFFF' ? '#E3E0D4' : look.bg} strokeWidth={1.5} strokeLinejoin="round" />
      </Svg>
      <T w="bold" size={hive.label.length > 3 ? 14 : 18} color={look.fg} lines={1} style={{ lineHeight: 23 }}>{hive.label}</T>
      <Ionicons name={look.mark} size={17} color={look.fg} />
    </Pressable>
  )
})

export function Honeycomb({ hives, width, onPress }: { hives: Hive[]; width: number; onPress: (h: Hive) => void }) {
  const w = Math.floor((width - PER_ROW * GAP) / (PER_ROW + 0.5))
  const rows: Hive[][] = []
  for (let i = 0; i < hives.length; i += PER_ROW) rows.push(hives.slice(i, i + PER_ROW))
  return (
    <View style={{ paddingBottom: Math.round(w * 0.24) }}>
      {rows.map((r, i) => (
        <View key={r[0].hive_id} style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP - Math.round(w * 0.283), marginStart: i % 2 ? (w + GAP) / 2 : 0 }}>
          {r.map(h => <Cell key={h.hive_id} hive={h} w={w} onPress={onPress} />)}
        </View>
      ))}
    </View>
  )
}
