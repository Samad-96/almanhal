// Finds a village by name (OpenStreetMap's Nominatim). Its rules: only when asked, never while typing.
export interface Village { id: string; name: string; area: string; lat: number; lng: number }

async function ask(query: string, country: string): Promise<Village[]> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15_000)
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ar${country}&q=${encodeURIComponent(query)}`, { headers: { 'User-Agent': 'BeekeepingApp/1.0' }, signal: stop.signal })
    if (!res.ok) throw new Error(String(res.status))
    return ((await res.json()) as any[]).map(r => {
      const [first, ...rest] = String(r.display_name).split(/[,،]\s*/)
      return { id: String(r.place_id), name: r.name || first, area: rest.filter(x => !/^\d+$/.test(x)).join('، '), lat: Number(r.lat), lng: Number(r.lon) }
    })
  } finally { clearTimeout(timer) }
}

/** Syria first; elsewhere only when nothing is found there. */
export async function findVillage(query: string): Promise<Village[]> {
  const near = await ask(query, '&countrycodes=sy')
  if (near.length) return near
  await new Promise(r => setTimeout(r, 1100)) // at most one request per second
  return ask(query, '')
}
