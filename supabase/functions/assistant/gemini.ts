// The only file that knows which AI is used.

import type { Row } from './store.ts'

export interface Content { role: string; parts: Row[] }
export interface Model {
  generate(system: string, contents: Content[], tools?: Row[]): Promise<Content>
}

export function gemini(apiKey: string, model: string, doFetch: typeof fetch = fetch): Model {
  return {
    async generate(system, contents, tools) {
      const res = await doFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          ...(tools?.length ? { tools: [{ functionDeclarations: tools }] } : {}),
          generationConfig: { temperature: 0.2 },
        }),
      })
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
      const json = await res.json()
      const content = json.candidates?.[0]?.content
      if (!content?.parts?.length) throw new Error(`Gemini gave no answer (${json.candidates?.[0]?.finishReason ?? json.promptFeedback?.blockReason ?? 'unknown'})`)
      return { role: 'model', parts: content.parts }
    },
  }
}
