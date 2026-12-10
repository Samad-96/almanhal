import { useState } from 'react'
import { View, Pressable, Text, Platform, StyleSheet } from 'react-native'
import DateTimePicker from '@react-native-community/datetimepicker'
import { colors, fontSizes } from '../lib/theme'

function isoToDate(iso: string): Date {
  if (!iso) return new Date()
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function dateToIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatDisplay(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function DateInput({
  value,
  onChange,
  optional = false,
}: {
  value: string
  onChange: (iso: string) => void
  optional?: boolean
}) {
  const [show, setShow] = useState(false)

  return (
    <View style={s.row}>
      <Pressable style={s.btn} onPress={() => setShow(true)}>
        <Text style={[s.text, !value && s.placeholder]}>
          {value ? formatDisplay(value) : 'اختر تاريخاً'}
        </Text>
        <Text style={s.icon}>📅</Text>
      </Pressable>

      {optional && !!value && (
        <Pressable onPress={() => onChange('')} style={s.clearBtn} hitSlop={8}>
          <Text style={s.clearText}>✕</Text>
        </Pressable>
      )}

      {show && (
        <DateTimePicker
          value={isoToDate(value)}
          mode="date"
          display={Platform.OS === 'android' ? 'default' : 'spinner'}
          onChange={(_, date) => {
            setShow(false)
            if (date) onChange(dateToIso(date))
          }}
        />
      )}
    </View>
  )
}

const s = StyleSheet.create({
  row:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, paddingVertical: 2 },
  btn:       { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text:      { fontSize: fontSizes.base, color: colors.gray[900] },
  placeholder: { color: colors.gray[400] },
  icon:      { fontSize: 14, color: colors.gray[500] },
  clearBtn:  { paddingHorizontal: 4 },
  clearText: { fontSize: fontSizes.sm, color: colors.gray[400] },
})
