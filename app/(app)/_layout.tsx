import { Stack } from 'expo-router'
import { kit } from '../../lib/theme'

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: kit.paper },
        animation: 'slide_from_left', // RTL-friendly: slides from left (forward)
      }}
    />
  )
}
