// What the AI hears in a field recording, and how the hives stand.
// Pure functions: tested without phone or network.

export type Step = 'up' | 'down'

export interface HeardHive {
  label:               string
  overall_health:      number | null
  queen_seen:          boolean | null
  brood_pattern:       string | null
  honey_stores:        string | null
  population_strength: string | null
  varroa_count:        number | null
  notes:               string | null
  unclear:             boolean
}
/** A row ended. `step` = where the next row lies, if it was said. */
export type Heard = { type: 'hive'; hive: HeardHive } | { type: 'row'; step: Step | null }

export function voicePrompt({ only, known = [], after }: { only?: string; known?: string[]; after?: string } = {}): string {
  return `أنت تستمع إلى نحّال سوري يفحص خلاياه ويتكلم وهو يعمل. استخرج ما قاله بالترتيب الزمني نفسه.
${only ? `التسجيل كله عن خلية واحدة رقمها "${only}"، حتى لو لم يذكر الرقم.\n` : ''}${known.length ? `أرقام الخلايا المعروفة هنا: ${known.join('، ')}. استعملها فقط لتمييز رقم غير واضح. إذا قال رقماً آخر بوضوح فاكتبه كما قاله.\n` : ''}${after ? `هذا التسجيل تكملة لتسجيل سابق، وآخر خلية فيه رقمها "${after}". إذا بدأ الكلام عنها دون ذكر الرقم فاستعمل هذا الرقم.\n` : ''}
أرجع JSON array فقط. كل عنصر أحد نوعين:

1) خلية: {"type":"hive","label":"33","overall_health":4,"queen_seen":true,"brood_frames":9,"honey_stores":"partial","population_strength":"strong","varroa":1,"weight":null,"notes":null,"unclear":false}
- label: رقم الخلية كما قاله، بأرقام غربية.
- overall_health: ممتازة=5، جيدة/منيحة=4، وسط=3، ضعيفة/تعبانة=2
- queen_seen: رأى الملكة=true، لم يرها أو لا توجد ملكة=false
- brood_frames: عدد براويز الحضنة
- honey_stores: ممتلئة/مليان="full"، متوسطة="partial"، منخفضة/قليل="low"، فارغة="empty"
- population_strength: قوية="strong"، متوسطة="medium"، ضعيفة="weak". فقط إذا تكلم عن قوة الخلية أو عدد النحل.
- varroa: خفيفة=1، متوسطة=2، كثيرة=3
- weight: "ثقيلة" أو "عادية" أو "خفيفة"
- notes: فقط ما قاله ولا مكان له في الحقول الأخرى، وإلا null. لا تكرر المعلومات.
- unclear: true إذا لم تكن متأكداً من الرقم أو الحالة.
- أي شيء لم يذكره = null. لا تخمّن.

2) نهاية صف: {"type":"row","direction":"up"}
- عندما يقول "صف جديد" أو "الصف التالي" أو "خلص الصف".
- direction: "up" إذا قال إلى الأعلى / فوق / لفوق، "down" إذا قال إلى الأسفل / تحت / لتحت، وإلا null.

تجاهل أي كلام آخر (أحاديث، هاتف، ضجيج). إذا لم تُذكر أي خلية أرجع [].`
}

const one = <T,>(v: unknown, allowed: readonly T[]): T | null => (allowed.includes(v as T) ? (v as T) : null)
const DIGITS = '٠١٢٣٤٥٦٧٨٩'
export const cleanLabel = (s: unknown) =>
  String(s ?? '').replace(/[٠-٩]/g, d => String(DIGITS.indexOf(d))).replace(/خلي[ةه]\s*(رقم)?/g, '').trim()

/** Checks the AI's answer field by field. Anything unknown becomes "not said". */
export function parseHeard(text: string): Heard[] {
  const m = text.match(/\[[\s\S]*\]/)
  if (!m) throw new Error('لم أفهم جواب التحليل')
  const out: Heard[] = []
  for (const x of JSON.parse(m[0]) as any[]) {
    if (x?.type === 'row') { out.push({ type: 'row', step: one(x.direction, ['up', 'down'] as const) }); continue }
    const label = cleanLabel(x?.label)
    if (!label) continue
    const frames = Number(x.brood_frames)
    const notes = [x.weight && `الوزن: ${x.weight}`, x.notes].filter(n => typeof n === 'string' && n.trim()).join(' · ')
    out.push({ type: 'hive', hive: {
      label,
      overall_health: one(x.overall_health, [5, 4, 3, 2]),
      queen_seen: one(x.queen_seen, [true, false]),
      brood_pattern: x.brood_frames != null && Number.isInteger(frames) && frames >= 0 && frames <= 40 ? String(frames) : null,
      honey_stores: one(x.honey_stores, ['full', 'partial', 'low', 'empty']),
      population_strength: one(x.population_strength, ['strong', 'medium', 'weak']),
      varroa_count: one(x.varroa, [1, 2, 3]),
      notes: notes || null,
      unclear: x.unclear === true,
    } })
  }
  return out
}

export interface Row { step: Step | null; labels: string[] }

/** Joins the pieces of a recording: one entry per hive (later words win), plus the rows as walked. */
export function combine(parts: Heard[][]): { hives: HeardHive[]; rows: Row[] } {
  const hives = new Map<string, HeardHive>()
  const rows: Row[] = [{ step: null, labels: [] }]
  for (const h of parts.flat()) {
    if (h.type === 'row') {
      // "new row" said twice, or before the first hive, does not make an empty row
      const last = rows[rows.length - 1]
      if (last.labels.length) rows.push({ step: h.step, labels: [] })
      else if (rows.length > 1 && h.step) last.step = h.step
      continue
    }
    const seen = hives.get(h.hive.label)
    if (!seen) { hives.set(h.hive.label, { ...h.hive }); rows[rows.length - 1].labels.push(h.hive.label); continue }
    for (const [k, v] of Object.entries(h.hive)) {
      if (k === 'notes') seen.notes = [seen.notes, v].filter((n, i, a) => n && a.indexOf(n) === i).join(' · ') || null
      else if (k === 'unclear') seen.unclear = seen.unclear || h.hive.unclear
      else if (v != null) (seen as any)[k] = v
    }
  }
  return { hives: [...hives.values()], rows: rows.filter(r => r.labels.length) }
}

export interface Walk {
  /** Where the next row lies when he did not say it */
  step: Step
  /** Walks back along the next row (true) or starts at the same end again */
  back: boolean
  /** End of the first row where he started, seen on the screen */
  from: 'right' | 'left'
  /** Hives per row, used only when no row end was said */
  perRow: number
}
export const DEFAULT_WALK: Walk = { step: 'up', back: true, from: 'right', perRow: 5 }

/** One row from right to left; null = an empty spot. */
export type Line = (string | null)[]

/** The picture of the place, top row first. A shorter row stands where he really walked it. */
export function arrange(rows: Row[], walk: Walk): Line[] {
  let source = rows
  if (rows.length === 1 && rows[0].labels.length > walk.perRow) {
    source = []
    for (let i = 0; i < rows[0].labels.length; i += walk.perRow) source.push({ step: null, labels: rows[0].labels.slice(i, i + walk.perRow) })
  }
  const picture: { labels: string[]; at: number; dir: 1 | -1 }[] = []
  let last: Step = walk.step, at = 0
  source.forEach((r, i) => {
    // Columns count from the right. Walking back starts above the end of the row before, otherwise at the first end again.
    const dir = (walk.from === 'left') !== (walk.back && i % 2 === 1) ? -1 : 1
    const row = { labels: r.labels, at: walk.back ? at : 0, dir } as const
    at = row.at + dir * (r.labels.length - 1)
    if (i > 0) last = r.step ?? last
    if (last === 'up' && i > 0) picture.unshift(row)
    else picture.push(row)
  })
  const right = Math.min(...picture.map(r => Math.min(r.at, r.at + r.dir * (r.labels.length - 1))))
  return picture.map(r => {
    const line: Line = []
    r.labels.forEach((l, n) => { line[r.at + r.dir * n - right] = l })
    return Array.from(line, x => x ?? null)
  })
}

const near = (rows: Line[]) => rows.filter(r => r.some(x => x))
/** Tap one hive, then another: two placed hives swap; a hive without a place goes after the other one. */
export function rearrange(rows: Line[], a: string, b: string): Line[] {
  if (a === b || !rows.some(r => r.includes(b))) return rows
  if (rows.some(r => r.includes(a))) return rows.map(r => r.map(x => (x === a ? b : x === b ? a : x)))
  return near(rows.map(r => r.flatMap(x => (x === b ? [b, a] : [x]))))
}
