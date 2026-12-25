import { useEffect } from 'react'
import { I18nManager } from 'react-native'
import { Stack, useRouter, useSegments } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { AuthProvider, useAuth } from '../contexts/AuthContext'
import { Session } from '@supabase/supabase-js'
import { useFonts } from 'expo-font'
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium'
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold'
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold'

SplashScreen.preventAutoHideAsync()

// Force RTL for Arabic — must be set before any render
I18nManager.allowRTL(true)
I18nManager.forceRTL(true)

// ─── Auth guard ───────────────────────────────────────────────────────────────
// SDK 52 uses useSegments + useRouter instead of Stack.Protected

function useProtectedRoute(session: Session | null, loading: boolean) {
  const segments  = useSegments()
  const router    = useRouter()

  useEffect(() => {
    if (loading) return
    const inApp = segments[0] === '(app)'
    if (!session && inApp)  router.replace('/sign-in')
    if (session  && !inApp) router.replace('/(app)')
  }, [session, loading, segments])
}

function RootNavigator() {
  const { session, loading: authLoading } = useAuth()
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold })
  // A missing font must never keep the app closed
  const loading = authLoading || (!fontsLoaded && !fontError)

  useProtectedRoute(session, loading)

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync()
  }, [loading])

  return (
    <Stack screenOptions={{ headerShown: false }} />
  )
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  )
}
