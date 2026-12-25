import { Redirect, useLocalSearchParams } from 'expo-router'

/** Now part of the hive record. */
export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <Redirect href={`/(app)/hive/${id}`} />
}
