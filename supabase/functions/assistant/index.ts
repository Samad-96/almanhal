// Entry point on Supabase. Needs the secret GEMINI_API_KEY (or almanhal-assistant, as Sam named it).
// Optional: GEMINI_MODEL, ASSISTANT_NAME.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { BusyError, gemini } from './gemini.ts'
import { handle, RequestError } from './handler.ts'
import { today } from './rules.ts'
import { supabaseStore } from './store.ts'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  const authorization = req.headers.get('Authorization') ?? ''
  try {
    // Acts as the signed-in user, so the database's own access rules apply
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user } } = await client.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
    if (!user) return json(401, { error: 'سجّل الدخول أولاً.' })

    const key = Deno.env.get('GEMINI_API_KEY') ?? Deno.env.get('almanhal-assistant')
    if (!key) throw new Error('GEMINI_API_KEY is not set')
    const body = await req.json().catch(() => { throw new RequestError(400, 'invalid JSON') })
    const now = new Date()
    return json(200, await handle(body, {
      store: supabaseStore(client), userId: user.id, now, day: today(now),
      model: gemini(key, [Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite', 'gemini-3.8-flash']),
      name: Deno.env.get('ASSISTANT_NAME') ?? 'رفيق',
    }))
  } catch (e) {
    if (e instanceof RequestError) return json(e.status, { error: e.message })
    console.error(e)
    if (e instanceof BusyError) return json(503, { error: 'رفيق مشغول الآن. جرّب بعد دقيقة.' })
    return json(500, { error: 'حدث خطأ. جرّب مرة أخرى.' })
  }
})
