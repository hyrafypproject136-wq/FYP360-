import { supabase } from './supabase'
import type { Settings } from './adminApi'

export interface Match {
  kind: 'proposal' | 'archive'
  ref_id: string
  title: string | null
  score: number
  shared: string[]
}

export interface Feedback {
  level: 'good' | 'warn'
  text: string
}

export interface ProposalAnalysis {
  proposal_id: string
  group_id: string
  text_hash: string
  keywords: string[]
  matches: Match[]
  max_score: number
  feedback: Feedback[]
  analyzed_at: string
}

export interface ArchiveRow {
  id: string
  title: string
  summary: string
  domain: string
  tech: string[]
  year: number | null
  institution: string
  source_url: string | null
  keywords: string[]
  has_vector: boolean
  created_at: string
}

export interface StaffMatch {
  profile_id: string
  display_name: string
  role: 'supervisor' | 'jury'
  similarity: number | null
  supervises: number
  jury_on: number
  is_supervisor: boolean
  on_jury: boolean
  conflict: boolean
  keywords: string[]
}

const check = <T,>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

const COLS = 'proposal_id, group_id, text_hash, keywords, matches, max_score, feedback, analyzed_at'

/** Analyses the signed-in user may see (security rules filter by group). Vectors are never downloaded. */
export async function loadAnalyses(groupId?: string): Promise<ProposalAnalysis[]> {
  let q = supabase.from('proposal_analysis').select(COLS)
  if (groupId) q = q.eq('group_id', groupId)
  return check<ProposalAnalysis[]>(await q).map((a) => ({ ...a, max_score: Number(a.max_score) }))
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('nlp-analyze', { body })
  if (error) {
    let msg = error.message
    try {
      const j = await (error as { context?: Response }).context?.json()
      if (j?.error) msg = j.error
    } catch {
      /* keep the generic message */
    }
    throw new Error(msg)
  }
  return data as T
}

/** Runs the AI analysis on all of a group's ideas (takes a few seconds). */
export const analyzeGroup = (groupId: string) => invoke<{ results: { proposal_id: string; max_score: number }[] }>({ action: 'analyze_group', group_id: groupId })
export const embedArchive = (limit = 6) => invoke<{ done: number; remaining: number }>({ action: 'embed_archive', limit })
export const embedStaff = () => invoke<{ done: number }>({ action: 'embed_staff' })

export async function recommendStaff(groupId: string): Promise<StaffMatch[]> {
  return check<StaffMatch[]>(await supabase.rpc('recommend_staff', { p_group_id: groupId }))
}

// ---------- archive

export async function loadArchive(): Promise<ArchiveRow[]> {
  return check<ArchiveRow[]>(
    await supabase.from('project_archive').select('id, title, summary, domain, tech, year, institution, source_url, keywords, created_at, has_vector').order('year', { ascending: false, nullsFirst: false }).order('title'),
  )
}

export type ArchiveDraft = Pick<ArchiveRow, 'title' | 'summary' | 'domain' | 'tech' | 'year' | 'institution' | 'source_url'>

export async function addArchive(rows: ArchiveDraft[]) {
  const clean = rows
    .map((r) => ({ ...r, title: r.title.trim(), summary: (r.summary ?? '').trim().slice(0, 2000), domain: (r.domain ?? '').trim().slice(0, 80), institution: (r.institution ?? '').trim().slice(0, 120) }))
    .filter((r) => r.title.length >= 3)
  let added = 0
  for (let i = 0; i < clean.length; i += 100) {
    const res = await supabase.from('project_archive').upsert(clean.slice(i, i + 100), { onConflict: 'title', ignoreDuplicates: true }).select('id')
    if (res.error && !/no unique|ON CONFLICT/i.test(res.error.message)) throw new Error(res.error.message)
    if (res.error) {
      // The title index is on lower(title); insert one by one and skip duplicates.
      for (const r of clean.slice(i, i + 100)) {
        const one = await supabase.from('project_archive').insert(r)
        if (!one.error) added++
        else if (!/duplicate/i.test(one.error.message)) throw new Error(one.error.message)
      }
    } else added += res.data?.length ?? 0
  }
  return added
}

export async function deleteArchive(id: string) {
  check(await supabase.from('project_archive').delete().eq('id', id))
}

/** Parses a CSV with a header row: title, summary, domain, tech (separated by ;), year, institution, source_url. */
export function parseArchiveCsv(text: string): ArchiveDraft[] {
  const rows: string[][] = []
  let cur: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') q = false
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { cur.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      cur.push(cell); rows.push(cur); cur = []; cell = ''
    } else cell += ch
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur) }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()))
  if (!head) return []
  const idx = (name: string) => head.findIndex((h) => h.trim().toLowerCase() === name)
  const ti = idx('title')
  if (ti < 0) throw new Error('The CSV needs a "title" column.')
  const get = (r: string[], name: string) => (idx(name) >= 0 ? (r[idx(name)] ?? '').trim() : '')
  return body.map((r) => ({
    title: (r[ti] ?? '').trim(),
    summary: get(r, 'summary'),
    domain: get(r, 'domain'),
    tech: get(r, 'tech').split(/[;|]/).map((x) => x.trim()).filter(Boolean),
    year: Number(get(r, 'year')) || null,
    institution: get(r, 'institution'),
    source_url: get(r, 'source_url') || null,
  }))
}

// ---------- levels

export type SimLevel = 'original' | 'similar' | 'high'
export function simLimits(s: Settings) {
  const n = (k: string, d: number) => (Number.isFinite(Number(s[k])) && s[k] !== undefined && s[k] !== '' ? Number(s[k]) : d)
  return { medium: n('similarity_medium', 50), high: n('similarity_high', 70) }
}
export function simLevel(score: number, s: Settings): SimLevel {
  const { medium, high } = simLimits(s)
  return score >= high ? 'high' : score >= medium ? 'similar' : 'original'
}
export const simLabel: Record<SimLevel, string> = { original: 'Original', similar: 'Similar', high: 'Too similar' }

export async function loadArchiveByIds(ids: string[]): Promise<Pick<ArchiveRow, 'id' | 'title' | 'institution' | 'year' | 'source_url'>[]> {
  if (!ids.length) return []
  return check(await supabase.from('project_archive').select('id, title, institution, year, source_url').in('id', ids))
}

/** Expertise text is short, so its raw similarity with a proposal sits lower; spread it over 0–100. */
export const staffMatchPercent = (sim: number | null) => (sim == null ? null : Math.round(Math.max(0, Math.min(1, (sim - 0.74) / (0.9 - 0.74))) * 100))
