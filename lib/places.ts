// The places (apiary stays) and hives shown on the start screen and in the honeycomb.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from './supabase'
import { formatDateAr } from './dates'
import { type Hive, newest, todayISO } from './attention'

export interface Place {
  apiary_id:    string
  name:         string
  region:       string | null
  season_start: string | null
  season_end:   string | null
  gps_lat:      number | null
  gps_lng:      number | null
}

export const isCurrent = (p: Place) => !p.season_end || p.season_end >= todayISO()
export const period = (p: Place) => (p.season_start ? formatDateAr(p.season_start, 'monthYear') : 'بدون تاريخ')

/** Newest stay first. */
export async function loadPlaces(): Promise<Place[]> {
  const { data, error } = await supabase.from('apiaries').select('apiary_id, name, region, season_start, season_end, gps_lat, gps_lng')
  if (error) throw new Error(error.message)
  return (data as Place[]).sort((a, b) => (b.season_start ?? '').localeCompare(a.season_start ?? ''))
}

export async function loadHives(apiaryId: string): Promise<Hive[]> {
  const { data, error } = await supabase
    .from('hives')
    .select('hive_id, apiary_id, label, status, inspections(check_date, created_at, overall_health, queen_seen, brood_pattern, honey_stores, varroa_count)')
    .eq('apiary_id', apiaryId)
  if (error) throw new Error(error.message)
  return (data ?? []).map((h: any) => ({
    hive_id: h.hive_id, apiary_id: h.apiary_id, label: String(h.label), status: h.status, last: newest(h.inspections ?? []),
  }))
}

// The place dad looked at last stays selected
const KEY = '@almanhal_place'
export const rememberPlace = (id: string) => AsyncStorage.setItem(KEY, id).catch(() => {})

export async function pickPlace(places: Place[]): Promise<Place | null> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null)
  return places.find(p => p.apiary_id === saved) ?? places.find(isCurrent) ?? places[0] ?? null
}
