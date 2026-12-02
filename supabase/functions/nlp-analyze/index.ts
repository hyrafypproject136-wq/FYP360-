// FYP360 · nlp-analyze Edge Function
// Natural-language analysis with Supabase's built-in gte-small model (free, no API key):
//   analyze_group  – meaning vectors, key terms, similarity matches and feedback for a group's proposals
//   embed_archive  – vectors for past projects that have none yet (coordinator)
//   embed_staff    – expertise vectors used for supervisor / jury recommendation (coordinator or the staff member)
//   compare        – similarity of two texts (coordinator; used to calibrate the scores)
// Deploy: supabase functions deploy nlp-analyze --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2'

// deno-lint-ignore no-explicit-any
declare const Supabase: any

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const model = new Supabase.ai.Session('gte-small')

// ------------------------------------------------------------------ text tools

const STOP = new Set(
  ('a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just let me more most my myself no nor not of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves ' +
    // words every FYP proposal uses, so they say nothing about the topic
    'project system app application use using used based students student user users will provide help helps make making also develop developed developing development build builds built new tool tools allow allows enable enables simple easy time way ways people work better one two three data information platform proposed propose able need needs ' +
    // labels added by proposalText() and filler words
    'objective objectives outcome outcomes domain type technologies technology every day days save saves university staff aim aims goal goals main feature features include includes including various different many much well will')
    .split(/\s+/),
)

/** Light stemming so "detecting", "detection" and "detects" meet. */
function stem(w: string) {
  for (const suf of ['ational', 'ization', 'ations', 'ation', 'ments', 'ment', 'ings', 'ing', 'ies', 'ied', 'ers', 'er', 'ed', 'es', 's']) {
    if (w.length > suf.length + 3 && w.endsWith(suf)) return w.slice(0, -suf.length) + (suf === 'ies' || suf === 'ied' ? 'y' : '')
  }
  return w
}

function terms(text: string) {
  const words = text.toLowerCase().replace(/[^a-z0-9+#.\s-]/g, ' ').split(/\s+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, '')).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    out.push(stem(words[i]))
    if (i + 1 < words.length) out.push(`${stem(words[i])} ${stem(words[i + 1])}`)
  }
  return { out, display: words }
}

/** Top key terms by TF-IDF against the whole corpus; shown with their original spelling. */
function keywords(text: string, df: Map<string, number>, nDocs: number, k = 10) {
  const { out, display } = terms(text)
  const titleTerms = new Set(terms(text.split(/[.\n]/)[0] ?? '').out)
  const tf = new Map<string, number>()
  for (const t of out) tf.set(t, (tf.get(t) ?? 0) + 1)
  const spell = new Map<string, string>()
  for (let i = 0; i < display.length; i++) {
    const s = stem(display[i])
    if (!spell.has(s)) spell.set(s, display[i])
    if (i + 1 < display.length) {
      const b = `${s} ${stem(display[i + 1])}`
      if (!spell.has(b)) spell.set(b, `${display[i]} ${display[i + 1]}`)
    }
  }
  const scored = [...tf.entries()]
    // A two-word term counts only when it appears in the title or more than once.
    .filter(([t, c]) => !t.includes(' ') || c > 2 || titleTerms.has(t))
    .map(([t, c]) => [t, (c / out.length) * Math.log((nDocs + 1) / ((df.get(t) ?? 0) + 1)) * (t.includes(' ') ? 1.6 : 1)] as const)
    .sort((a, b) => b[1] - a[1])
  const picked: string[] = []
  for (const [t] of scored) {
    if (picked.some((p) => p.split(' ').includes(t) || t.split(' ').includes(p))) continue
    picked.push(t)
    if (picked.length >= k) break
  }
  return picked.map((t) => spell.get(t) ?? t)
}

const stemsOf = (list: string[]) => new Set(list.flatMap((k) => k.toLowerCase().split(' ').map(stem)))

async function embed(text: string): Promise<number[]> {
  const v = await model.run(text.slice(0, 2400), { mean_pool: true, normalize: true })
  return Array.from(v as number[])
}

const cosine = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0)

/**
 * Raw cosine from gte-small sits high even for unrelated English (≈0.70–0.75), so it is spread
 * over 0–100 between LOW (unrelated) and HIGH (near copy). Calibrated on FYP-style texts.
 */
const LOW = Number(Deno.env.get('NLP_LOW') ?? '0.81')
const HIGH = Number(Deno.env.get('NLP_HIGH') ?? '0.96')
const toPercent = (c: number) => Math.round(Math.max(0, Math.min(1, (c - LOW) / (HIGH - LOW))) * 100)

// ------------------------------------------------------------------ corpus (for key terms)

async function corpus() {
  const [{ data: props }, { data: arch }] = await Promise.all([
    admin.from('proposals').select('title, summary'),
    admin.from('project_archive').select('title, summary'),
  ])
  const docs = [...(props ?? []), ...(arch ?? [])].map((d) => `${d.title} ${d.summary}`)
  const df = new Map<string, number>()
  for (const d of docs) for (const t of new Set(terms(d).out)) df.set(t, (df.get(t) ?? 0) + 1)
  return { df, n: docs.length }
}

// ------------------------------------------------------------------ proposal analysis

interface Proposal {
  id: string
  group_id: string
  slot: number
  title: string
  summary: string
  objectives: string
  outcomes: string
  project_type: string
  domain: string
  tech_stack: string[]
  apis: string
}

const proposalText = (p: Proposal) =>
  `${p.title}. ${p.title}. ${p.summary}\nObjectives: ${p.objectives}\nOutcomes: ${p.outcomes}\nDomain: ${p.domain}. Type: ${p.project_type}. Technologies: ${(p.tech_stack ?? []).join(', ')}`

async function hash(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32)
}

const wc = (t: string) => (t.trim().match(/\S+/g) ?? []).length

function feedbackFor(p: Proposal, score: number, medium: number, high: number) {
  const f: { level: 'good' | 'warn'; text: string }[] = []
  const words = wc(p.summary)
  if (words < 200) f.push({ level: 'warn', text: `The abstract has ${words} words. It needs 200–250: add the problem, who it helps and how you will build it.` })
  else if (words > 250) f.push({ level: 'warn', text: `The abstract has ${words} words. Cut it to 250 or fewer.` })
  else f.push({ level: 'good', text: `Abstract length is right (${words} words).` })

  const obj = p.objectives ?? ''
  const objCount = obj.split(/\n|;|•|(?:\d+[.)])/).filter((x) => wc(x) >= 3).length
  if (objCount < 2) f.push({ level: 'warn', text: 'Write at least two separate objectives, one per line.' })
  if (!/\d|%|accura|reduc|increas|improv|measur|evaluat|test|within|less than|at least/i.test(obj))
    f.push({ level: 'warn', text: 'The objectives do not say how success will be measured. Add a target, e.g. "reach 90% accuracy" or "cut waiting time by half".' })
  else f.push({ level: 'good', text: 'Objectives include something measurable.' })

  if (wc(p.outcomes ?? '') < 10) f.push({ level: 'warn', text: 'Describe the expected outcomes in more detail (what will exist at the end).' })
  if ((p.tech_stack ?? []).length < 2) f.push({ level: 'warn', text: 'List at least two technologies in the tech stack.' })
  if (wc(p.apis ?? '') < 1) f.push({ level: 'warn', text: 'Name the APIs or external services you plan to use (or write "None").' })
  if (wc(p.title) < 3) f.push({ level: 'warn', text: 'Make the title more specific (what it does and for whom).' })

  if (score >= high) f.unshift({ level: 'warn', text: `This idea is ${score}% similar to existing work. Change the problem, users or method so it is clearly new.` })
  else if (score >= medium) f.unshift({ level: 'warn', text: `This idea is ${score}% similar to existing work. Explain what makes yours different.` })
  else f.unshift({ level: 'good', text: `Looks original (${score}% similarity).` })
  return f
}

async function settingNum(key: string, d: number) {
  const { data } = await admin.from('app_settings').select('value').eq('key', key).maybeSingle()
  const n = Number(data?.value)
  return Number.isFinite(n) ? n : d
}

async function analyzeProposal(p: Proposal, df: Map<string, number>, n: number, medium: number, high: number) {
  const text = proposalText(p)
  const vec = await embed(text)
  const myKeys = keywords(text, df, n)
  // Store the vector first so neighbours can be searched with it.
  await admin.from('proposal_analysis').upsert({ proposal_id: p.id, group_id: p.group_id, text_hash: await hash(text), embedding: JSON.stringify(vec), keywords: myKeys })

  const { data: near, error } = await admin.rpc('nlp_neighbours', { p_embedding: JSON.stringify(vec), p_exclude_group: p.group_id, p_k: 6 })
  if (error) throw new HttpError(500, error.message)

  const propIds = (near ?? []).filter((x: { kind: string }) => x.kind === 'proposal').map((x: { ref_id: string }) => x.ref_id)
  const archIds = (near ?? []).filter((x: { kind: string }) => x.kind === 'archive').map((x: { ref_id: string }) => x.ref_id)
  const [{ data: pa }, { data: ar }] = await Promise.all([
    propIds.length ? admin.from('proposal_analysis').select('proposal_id, keywords').in('proposal_id', propIds) : Promise.resolve({ data: [] }),
    archIds.length ? admin.from('project_archive').select('id, title, keywords').in('id', archIds) : Promise.resolve({ data: [] }),
  ])
  const keysOf = new Map<string, string[]>()
  for (const r of pa ?? []) keysOf.set(r.proposal_id, r.keywords ?? [])
  const titles = new Map<string, string>()
  for (const r of ar ?? []) {
    keysOf.set(r.id, r.keywords ?? [])
    titles.set(r.id, r.title)
  }

  const mine = stemsOf(myKeys)
  const matches = (near ?? [])
    .map((x: { kind: string; ref_id: string; similarity: number }) => {
      const other = keysOf.get(x.ref_id) ?? []
      const shared = other.filter((k) => k.toLowerCase().split(' ').some((w) => mine.has(stem(w)))).slice(0, 6)
      return { kind: x.kind, ref_id: x.ref_id, title: x.kind === 'archive' ? titles.get(x.ref_id) ?? null : null, score: toPercent(x.similarity), shared }
    })
    .sort((a: { score: number }, b: { score: number }) => b.score - a.score)
    .slice(0, 5)
  const max = matches[0]?.score ?? 0
  const feedback = feedbackFor(p, max, medium, high)
  await admin.from('proposal_analysis').update({ matches, max_score: max, feedback, analyzed_at: new Date().toISOString() }).eq('proposal_id', p.id)
  return { proposal_id: p.id, max_score: max }
}

// ------------------------------------------------------------------ handler

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const caller = createClient(url, anonKey, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } })
    const { data: me } = await caller.rpc('whoami').maybeSingle<{ role: string; profile_id: string | null; group_id: string | null }>()
    if (!me) throw new HttpError(401, 'Sign in first.')
    const body = await req.json()

    switch (body.action) {
      case 'analyze_group': {
        const groupId = String(body.group_id ?? '')
        // The caller must be allowed to see the group (security rules decide).
        const { data: g } = await caller.from('groups').select('id').eq('id', groupId).maybeSingle()
        if (!g) throw new HttpError(403, 'You cannot analyse this group.')
        const { data: props } = await admin.from('proposals').select('*').eq('group_id', groupId).order('slot')
        const list = ((props ?? []) as Proposal[]).filter((p) => p.title?.trim() && p.summary?.trim())
        if (!list.length) throw new HttpError(400, 'Write at least one idea with a title and abstract first.')
        const [{ df, n }, medium, high] = await Promise.all([corpus(), settingNum('similarity_medium', 50), settingNum('similarity_high', 70)])
        const results = []
        for (const p of list) results.push(await analyzeProposal(p, df, n, medium, high))
        return json({ results })
      }

      case 'embed_archive': {
        if (me.role !== 'coordinator') throw new HttpError(403, 'Only the FYP coordinator can do this.')
        const { data: rows } = await admin.from('project_archive').select('id, title, summary, domain, tech').is('embedding', null).limit(Math.min(Number(body.limit) || 6, 10))
        const { df, n } = await corpus()
        for (const r of rows ?? []) {
          const text = `${r.title}. ${r.title}. ${r.summary}\nDomain: ${r.domain}. Technologies: ${(r.tech ?? []).join(', ')}`
          const vec = await embed(text)
          await admin.from('project_archive').update({ embedding: JSON.stringify(vec), keywords: keywords(text, df, n) }).eq('id', r.id)
        }
        const { count } = await admin.from('project_archive').select('id', { count: 'exact', head: true }).is('embedding', null)
        return json({ done: rows?.length ?? 0, remaining: count ?? 0 })
      }

      case 'embed_staff': {
        let ids: string[]
        if (me.role === 'coordinator') {
          const { data } = await admin.from('profiles').select('id').in('role', ['supervisor', 'jury'])
          ids = (data ?? []).map((x) => x.id)
        } else if (me.role === 'supervisor' || me.role === 'jury') ids = [me.profile_id!]
        else throw new HttpError(403, 'Only staff can do this.')
        let done = 0
        for (const id of ids) {
          const { data: p } = await admin.from('profiles').select('display_name, department, expertise').eq('id', id).single()
          const { data: sup } = await admin.from('groups').select('approved_proposal_id').eq('supervisor_id', id).not('approved_proposal_id', 'is', null)
          const pids = (sup ?? []).map((x) => x.approved_proposal_id)
          const { data: titles } = pids.length ? await admin.from('proposals').select('title, domain').in('id', pids) : { data: [] }
          const exp = (p?.expertise ?? []) as string[]
          if (!exp.length && !(titles ?? []).length) {
            await admin.from('staff_embeddings').delete().eq('profile_id', id)
            continue
          }
          const projects = (titles ?? []).map((t) => `${t.title} (${t.domain})`)
          const text = [exp.length ? `Expertise: ${exp.join(', ')}. ${exp.join('. ')}.` : '', p?.department ? `Department: ${p.department}.` : '', projects.length ? `Supervised projects: ${projects.join('; ')}` : ''].filter(Boolean).join(' ')
          const h = await hash(text)
          const { data: old } = await admin.from('staff_embeddings').select('text_hash').eq('profile_id', id).maybeSingle()
          if (old?.text_hash === h) continue
          await admin.from('staff_embeddings').upsert({ profile_id: id, text_hash: h, embedding: JSON.stringify(await embed(text)), keywords: exp.length ? exp : (titles ?? []).map((t) => t.title).slice(0, 4), updated_at: new Date().toISOString() })
          done++
        }
        return json({ done })
      }

      case 'compare': {
        if (me.role !== 'coordinator') throw new HttpError(403, 'Only the FYP coordinator can do this.')
        const [a, b] = await Promise.all([embed(String(body.a ?? '')), embed(String(body.b ?? ''))])
        const c = cosine(a, b)
        return json({ cosine: c, percent: toPercent(c) })
      }

      default:
        throw new HttpError(400, 'Unknown action.')
    }
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    return json({ error: e instanceof Error ? e.message : 'Something went wrong.' }, status)
  }
})
