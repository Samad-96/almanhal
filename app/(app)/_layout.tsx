import { Stack } from 'expo-router'
import { ui } from '../../lib/theme'

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: ui.paper },
        animation: 'slide_from_left', // RTL-friendly: slides from left (forward)
      }}
    />
  )
}
