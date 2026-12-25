// The only file that knows which AI is used.

import type { Row } from './store.ts'

export interface Content { role: string; parts: Row[] }
export interface Model {
  generate(system: string, contents: Content[], tools?: Row[]): Promise<Content>
}

/** Google is overloaded or the limit is reached, also after trying again. */
export class BusyError extends Error {}
const BUSY = [429, 500, 503]

/** `models` in order of preference. When one is overloaded: once more, then the next one. */
export function gemini(apiKey: string, models: string[], doFetch: typeof fetch = fetch, pause = 1200, patience = 20_000): Model {
  const tries = [models[0], ...models]
  let at = 0 // stays with the model that answered, for the rest of this message
  return {
    async generate(system, contents, tools) {
      const call = (model: string) => doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(patience),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          ...(tools?.length ? { tools: [{ functionDeclarations: tools }] } : {}),
          generationConfig: { temperature: 0.2 },
        }),
      }).catch(e => { // no answer in time counts as overloaded
        if (e?.name === 'TimeoutError') return new Response('no answer in time', { status: 503 })
        throw e
      })
      let res = await call(tries[at])
      while (BUSY.includes(res.status) && at < tries.length - 1) {
        console.warn(`Gemini ${res.status} from ${tries[at]}, trying again`)
        await res.body?.cancel()
        await new Promise(r => setTimeout(r, pause))
        res = await call(tries[++at])
      }
      if (BUSY.includes(res.status)) throw new BusyError(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
      const json = await res.json()
      const content = json.candidates?.[0]?.content
      if (!content?.parts?.length) throw new Error(`Gemini gave no answer (${json.candidates?.[0]?.finishReason ?? json.promptFeedback?.blockReason ?? 'unknown'})`)
      return { role: 'model', parts: content.parts }
    },
  }
}
