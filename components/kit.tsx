// Building blocks of the new design. RTL is forced, so 'row' runs right to left.
import { ReactNode } from 'react'
import { ImageBackground, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, kit } from '../lib/theme'

export type IconName = keyof typeof Ionicons.glyphMap

// Android measures this font a little too narrow (more so with the phone's bold
// text setting) and cuts off the last letters. The space at the end gives it room.
const room = (text: ReactNode) => (Platform.OS === 'android' && /[ء-ي]/.test(String(text)) ? '\u00A0\u00A0' : '')

export function T({ children, size = 18, w = 'medium', color = kit.ink, style, lines }: {
  children: ReactNode; size?: number; w?: keyof typeof font; color?: string; style?: StyleProp<TextStyle>; lines?: number
}) {
  return <Text numberOfLines={lines} style={[{ fontFamily: font[w], fontSize: size, lineHeight: Math.round(size * 1.5), color }, style]}>{children}{room(children)}</Text>
}

export function Hero({ children, photo }: { children: ReactNode; photo?: boolean }) {
  const top = useSafeAreaInsets().top
  const inner = <View style={[k.hero, { paddingTop: top + 14 }]}>{children}</View>
  return (
    <View style={k.heroWrap}>
      {photo
        ? <ImageBackground source={require('../assets/comb.jpg')} resizeMode="cover" imageStyle={{ opacity: 0.24 }}>{inner}</ImageBackground>
        : inner}
    </View>
  )
}

export function IconButton({ icon, label, onPress, dark }: { icon: IconName; label: string; onPress: () => void; dark?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [k.icon, dark && { backgroundColor: 'rgba(255,255,255,0.14)' }, pressed && k.pressed]}>
      <Ionicons name={icon} size={26} color={dark ? '#fff' : kit.ink} />
    </Pressable>
  )
}

const BTN = {
  honey: { bg: kit.honey, fg: kit.ink },
  dark:  { bg: kit.ink,   fg: '#fff' },
  soft:  { bg: kit.alt,   fg: kit.ink },
  danger: { bg: kit.badBg, fg: kit.bad },
  glass: { bg: 'rgba(255,255,255,0.14)', fg: '#fff' },
}
export function Button({ label, icon, onPress, look = 'honey', small, style }: {
  label: string; icon?: IconName; onPress: () => void; look?: keyof typeof BTN; small?: boolean; style?: StyleProp<ViewStyle>
}) {
  const c = BTN[look]
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [k.btn, { backgroundColor: c.bg, minHeight: small ? 60 : 72 }, look === 'honey' && k.glow, pressed && k.pressed, style]}>
      {icon && <Ionicons name={icon} size={small ? 24 : 28} color={c.fg} />}
      <T w="bold" size={small ? 18 : 20} color={c.fg} style={{ textAlign: 'center', flexShrink: 1 }}>{label}</T>
    </Pressable>
  )
}

export function Card({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  if (!onPress) return <View style={[k.card, style]}>{children}</View>
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [k.card, style, pressed && k.pressed]}>{children}</Pressable>
  )
}

export function Chip({ label, on, count, onPress }: { label: string; on?: boolean; count?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} style={[k.chip, on && { backgroundColor: kit.ink }]}>
      <T w="semi" size={16} color={on ? '#fff' : kit.ink}>{label}</T>
      {count !== undefined && <T w="bold" size={17} color={on ? '#fff' : kit.ink}>{count}</T>}
    </Pressable>
  )
}

export function Tip({ children, look = 'soft' }: { children: ReactNode; look?: 'soft' | 'bad' | 'ok' }) {
  const c = { soft: [kit.alt, kit.ink], bad: [kit.badBg, kit.bad], ok: [kit.okBg, kit.ok] }[look]
  return <View style={[k.tip, { backgroundColor: c[0] }]}><T size={16} w={look === 'soft' ? 'medium' : 'bold'} color={c[1]}>{children}</T></View>
}

export function Fact({ label, value }: { label: string; value: string }) {
  return <View style={[k.card, k.fact]}><T size={15} color={kit.ink2}>{label}</T><T w="bold">{value}</T></View>
}

/** A panel that slides up. Tapping beside it or the phone's back button closes it. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const bottom = useSafeAreaInsets().bottom
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={k.shade}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="إغلاق" />
        <View style={k.sheet}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 20 + bottom, gap: 14 }}>
            {title && (
              <View style={k.row}>
                <T w="bold" size={24} style={{ flex: 1 }}>{title}</T>
                <IconButton icon="close" label="إغلاق" onPress={onClose} />
              </View>
            )}
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

export const shadow: ViewStyle = { elevation: 4, shadowColor: kit.ink, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }

export const k = StyleSheet.create({
  screen:   { flex: 1, backgroundColor: kit.paper },
  body:     { padding: 20, gap: 16 },
  row:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heroWrap: { backgroundColor: kit.ink, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  hero:     { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  icon:     { width: 56, height: 56, borderRadius: 18, backgroundColor: kit.alt, alignItems: 'center', justifyContent: 'center' },
  btn:      { borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  glow:     { elevation: 8, shadowColor: kit.honey, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  card:     { backgroundColor: kit.card, borderRadius: 24, padding: 16, ...shadow },
  fact:     { flex: 1, borderRadius: 18, paddingVertical: 12 },
  chip:     { minHeight: 52, paddingHorizontal: 16, borderRadius: 26, backgroundColor: kit.card, flexDirection: 'row', alignItems: 'center', gap: 2, ...shadow },
  tip:      { borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12 },
  pressed:  { opacity: 0.75, transform: [{ scale: 0.98 }] },
  shade:    { flex: 1, backgroundColor: 'rgba(17,19,16,0.5)', justifyContent: 'flex-end' },
  sheet:    { backgroundColor: kit.paper, borderTopLeftRadius: 32, borderTopRightRadius: 32, maxHeight: '90%' },
})
