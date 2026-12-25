// Form fields: choices as large buttons, a number pad for amounts, typing only for free text.
import { ReactNode, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import DateTimePicker from '@react-native-community/datetimepicker'
import { Ionicons } from '@expo/vector-icons'
import { todayISO } from '../lib/attention'
import { formatDateAr } from '../lib/dates'
import { font, kit } from '../lib/theme'
import { Button, Chip, k, shadow, Sheet, T } from './kit'

export type Option = { value: string; label: string }
type Base = { label: string; required?: boolean; error?: boolean; hint?: string }

export function Field({ label, required, error, hint, children }: Base & { children: ReactNode }) {
  return (
    <View style={[{ gap: 8 }, error && f.error]}>
      <View style={[k.row, { gap: 6, flexWrap: 'wrap' }]}>
        <T w="bold">{label}</T>
        {required && <T size={15} color={kit.ink2}>مطلوب</T>}
      </View>
      {hint && <T size={15} color={kit.ink2}>{hint}</T>}
      {children}
      {error && <T size={16} w="bold" color={kit.red}>هذا الحقل مطلوب</T>}
    </View>
  )
}

export function OneField({ options, value, onChange, ...base }: Base & { options: Option[]; value: string | null; onChange: (v: string | null) => void }) {
  return <Field {...base}><Options options={options} on={v => v === value} onPress={v => onChange(v === value && !base.required ? null : v)} /></Field>
}

export function ManyField({ options, value, onChange, ...base }: Base & { options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  return <Field {...base}><Options options={options} on={v => value.includes(v)} onPress={v => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v])} /></Field>
}

function Options({ options, on, onPress }: { options: Option[]; on: (v: string) => boolean; onPress: (v: string) => void }) {
  const cols = options.length === 2 || options.length === 4 ? 2 : 3
  return (
    <View style={f.grid}>
      {options.map(o => (
        <Pressable key={o.value} onPress={() => onPress(o.value)} accessibilityRole="button" accessibilityState={{ selected: on(o.value) }}
          style={({ pressed }) => [f.option, { flexBasis: cols === 2 ? '46%' : '30%' }, on(o.value) && { backgroundColor: kit.ink }, pressed && k.pressed]}>
          <T w="semi" size={17} color={on(o.value) ? '#fff' : kit.ink} style={{ textAlign: 'center' }}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  )
}

export function TextField({ value, onChange, placeholder, long, phone, ...base }: Base & { value: string; onChange: (v: string) => void; placeholder?: string; long?: boolean; phone?: boolean }) {
  return (
    <Field {...base}>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#6B6D65" accessibilityLabel={base.label}
        multiline={long} keyboardType={phone ? 'phone-pad' : 'default'} style={[f.input, long && { minHeight: 100, textAlignVertical: 'top', paddingTop: 14 }]} />
    </Field>
  )
}

const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back']

/** `decimals` swaps the 000 key for a decimal point (kg, km). */
export function NumberField({ value, onChange, unit, decimals, plain, ...base }: Base & { value: string; onChange: (v: string) => void; unit?: string; decimals?: boolean; plain?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const show = (v: string) => (plain ? v : v.replace(/^\d+/, n => Number(n).toLocaleString('en-US')))
  const press = (key: string) => setDraft(d => {
    const v = d ?? ''
    if (key === 'back') return v.slice(0, -1)
    if (key === '.') return v.includes('.') ? v : `${v || '0'}.`
    return (v + key).replace(/^0+(?=\d)/, '').slice(0, 11)
  })
  const close = () => setDraft(null)
  return (
    <Field {...base}>
      <Pressable onPress={() => setDraft(value)} accessibilityRole="button" accessibilityLabel={`${base.label} ${value ? show(value) : 'فارغ'}`} style={({ pressed }) => [f.value, pressed && k.pressed]}>
        {value ? <T w="bold" size={21}>{show(value)}</T> : <T size={16} color={kit.ink2}>اضغط للإدخال</T>}
        {unit && <T size={16} color={kit.ink2}>{unit}</T>}
      </Pressable>
      <Sheet open={draft !== null} onClose={close} title={base.label}>
        <View style={[f.value, { justifyContent: 'center', gap: 8, minHeight: 80 }]}>
          <T w="bold" size={36} lines={1} style={{ lineHeight: 50 }}>{draft ? show(draft) : '0'}</T>
          {unit && <T color={kit.ink2}>{unit}</T>}
        </View>
        <View style={f.pad}>
          {PAD.map(p => (p === '000' && (decimals || plain) ? (decimals ? '.' : '') : p)).map((key, i) => (
            <Pressable key={i} disabled={!key} onPress={() => press(key)} accessibilityRole="button" accessibilityLabel={key === 'back' ? 'مسح رقم' : key}
              style={({ pressed }) => [f.key, !key && { opacity: 0 }, pressed && k.pressed]}>
              {key === 'back' ? <Ionicons name="backspace-outline" size={28} color={kit.ink} /> : <T w="bold" size={26}>{key}</T>}
            </Pressable>
          ))}
        </View>
        <Button label="تم" onPress={() => { onChange((draft ?? '').replace(/\.$/, '')); close() }} />
      </Sheet>
    </Field>
  )
}

const iso = (d: Date) => todayISO(d)
const shift = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }

export function DateField({ value, onChange, ...base }: Base & { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [y, m, d] = value ? value.split('-').map(Number) : []
  return (
    <Field {...base}>
      <View style={f.grid}>
        <Chip label="اليوم" on={value === shift(0)} onPress={() => onChange(shift(0))} />
        <Chip label="أمس" on={value === shift(-1)} onPress={() => onChange(shift(-1))} />
        {!base.required && !!value && <Chip label="بدون تاريخ" onPress={() => onChange('')} />}
      </View>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={({ pressed }) => [f.value, pressed && k.pressed]}>
        {value ? <T w="bold" size={19}>{formatDateAr(new Date(y, m - 1, d))}</T> : <T size={16} color={kit.ink2}>اضغط لاختيار التاريخ</T>}
        <Ionicons name="calendar-outline" size={24} color={kit.ink} />
      </Pressable>
      {open && (
        <DateTimePicker mode="date" value={value ? new Date(y, m - 1, d) : new Date()}
          onChange={(e, date) => { setOpen(false); if (e.type === 'set' && date) onChange(iso(date)) }} />
      )}
    </Field>
  )
}

const f = StyleSheet.create({
  error:  { borderWidth: 3, borderColor: kit.red, borderRadius: 20, padding: 12 },
  grid:   { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  option: { flexGrow: 1, minHeight: 64, borderRadius: 18, backgroundColor: kit.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 6, ...shadow },
  input:  { minHeight: 64, borderRadius: 18, borderWidth: 2, borderColor: '#D8D5C9', backgroundColor: kit.card, paddingHorizontal: 16, fontFamily: font.semi, fontSize: 18, color: kit.ink, textAlign: 'right' },
  value:  { minHeight: 64, borderRadius: 18, backgroundColor: kit.card, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', ...shadow },
  pad:    { flexDirection: 'row', flexWrap: 'wrap', gap: 8, direction: 'ltr' },
  key:    { flexBasis: '31%', flexGrow: 1, minHeight: 64, borderRadius: 18, backgroundColor: kit.card, alignItems: 'center', justifyContent: 'center', ...shadow },
})
