/* eslint-disable react-refresh/only-export-components */
import { BookOpen, CheckCircle2, CircleAlert, RefreshCw, Sparkles, UsersRound } from 'lucide-react'
import type { Settings } from '../lib/adminApi'
import type { Proposal } from '../lib/proposalsApi'
import { simLabel, simLevel, type ProposalAnalysis } from '../lib/nlpApi'
import { riskLabel, type Risk } from '../lib/risk'
import { Button, cx, formatDate } from './ui'

const tone = {
  original: { bar: 'bg-good', text: 'text-good', soft: 'bg-good-soft text-good' },
  similar: { bar: 'bg-kiet-orange', text: 'text-warn', soft: 'bg-warn-soft text-warn' },
  high: { bar: 'bg-bad', text: 'text-bad', soft: 'bg-bad-soft text-bad' },
}

/** Has the idea changed since it was analysed? */
export const isStale = (a: ProposalAnalysis | undefined, p: Proposal | undefined) => !!a && !!p && new Date(p.updated_at).getTime() > new Date(a.analyzed_at).getTime() + 1000

export function SimilarityBadge({ analysis, settings, proposal }: { analysis?: ProposalAnalysis; settings: Settings; proposal?: Proposal }) {
  if (!analysis) return <span className="inline-flex items-center gap-1 h-5 px-2 rounded-full text-[11px] font-semibold bg-surface-2 text-ink-3"><Sparkles size={11} />Not checked</span>
  const lvl = simLevel(analysis.max_score, settings)
  return (
    <span className={cx('inline-flex items-center gap-1 h-5 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap', tone[lvl].soft)} title={isStale(analysis, proposal) ? 'The idea changed after this check' : undefined}>
      <Sparkles size={11} />{analysis.max_score}% · {simLabel[lvl]}{isStale(analysis, proposal) ? ' · old' : ''}
    </span>
  )
}

/**
 * AI analysis of one idea: similarity, closest matches, shared and key terms, and feedback.
 * `resolve` turns another group's proposal id into a label (staff only); students see "Another group's idea".
 */
export function AnalysisPanel({
  analysis,
  proposal,
  settings,
  resolve,
  onCheck,
  busy,
  canCheck = true,
}: {
  analysis?: ProposalAnalysis
  proposal?: Proposal
  settings: Settings
  resolve?: (proposalId: string) => string | null
  onCheck?: () => void
  busy?: boolean
  canCheck?: boolean
}) {
  const stale = isStale(analysis, proposal)
  const head = (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-kiet-cyan-soft text-accent grid place-items-center"><Sparkles size={18} /></span>
        <div>
          <div className="text-[15px] font-medium text-primary">AI originality check</div>
          <div className="text-[12px] text-ink-3">{analysis ? `Checked ${formatDate(analysis.analyzed_at)}${stale ? ' · the idea changed since' : ''}` : 'Compares this idea with this year’s ideas and 300+ past FYPs.'}</div>
        </div>
      </div>
      {onCheck && canCheck && (
        <Button variant={analysis && !stale ? 'secondary' : 'primary'} size="sm" icon={RefreshCw} disabled={busy} onClick={onCheck}>
          {busy ? 'Checking…' : analysis ? 'Check again' : 'Check originality'}
        </Button>
      )}
    </div>
  )
  if (!analysis) return <div className="rounded-2xl border border-dashed border-card-border p-5">{head}{busy && <p className="text-[13px] text-ink-3">Reading the idea and comparing it with other projects… this takes a few seconds.</p>}</div>

  const lvl = simLevel(analysis.max_score, settings)
  return (
    <div className="rounded-2xl border border-card-border p-5 bg-card">
      {head}
      <div className="grid md:grid-cols-[220px_1fr] gap-5">
        <div className="rounded-xl bg-surface p-4">
          <div className="text-[12px] text-ink-3 mb-1">Highest similarity</div>
          <div className={cx('text-[34px] font-semibold leading-none', tone[lvl].text)}>{analysis.max_score}%</div>
          <div className={cx('inline-flex mt-2 px-2.5 py-0.5 rounded-full text-[12px] font-semibold', tone[lvl].soft)}>{simLabel[lvl]}</div>
          <div className="mt-3 h-2 rounded-full bg-surface-2 overflow-hidden"><div className={cx('h-full rounded-full', tone[lvl].bar)} style={{ width: `${analysis.max_score}%` }} /></div>
          {analysis.keywords.length > 0 && (
            <div className="mt-4">
              <div className="eyebrow text-[10px] text-ink-3 mb-1.5">Key terms</div>
              <div className="flex flex-wrap gap-1">
                {analysis.keywords.slice(0, 8).map((k) => <span key={k} className="px-2 py-0.5 rounded-md bg-white border border-card-border text-[11px] text-ink-2">{k}</span>)}
              </div>
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="eyebrow text-[10px] text-ink-3 mb-2">Closest projects</div>
          {analysis.matches.length === 0 ? (
            <p className="text-[13px] text-ink-3">Nothing similar was found.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {analysis.matches.slice(0, 4).map((m) => {
                const ml = simLevel(m.score, settings)
                const label = m.kind === 'archive' ? m.title ?? 'Past project' : resolve?.(m.ref_id) ?? 'Another group’s idea this year'
                return (
                  <li key={m.ref_id} className="flex items-start gap-3 rounded-xl border border-card-border p-3">
                    <span className="w-8 h-8 rounded-lg bg-surface text-ink-3 grid place-items-center shrink-0">{m.kind === 'archive' ? <BookOpen size={15} /> : <UsersRound size={15} />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-medium text-primary leading-snug">{label}</span>
                        <span className={cx('text-[13px] font-semibold whitespace-nowrap', tone[ml].text)}>{m.score}%</span>
                      </div>
                      <div className="text-[11px] text-ink-3">{m.kind === 'archive' ? 'Past FYP (archive)' : 'Current proposal'}</div>
                      {m.shared.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {m.shared.map((t) => <span key={t} className="px-1.5 py-0.5 rounded bg-kiet-orange-soft text-[#B45309] text-[11px]">{t}</span>)}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
      {analysis.feedback.length > 0 && (
        <div className="mt-5">
          <div className="eyebrow text-[10px] text-ink-3 mb-2">Suggestions</div>
          <ul className="grid sm:grid-cols-2 gap-2">
            {analysis.feedback.map((f, i) => (
              <li key={i} className={cx('flex items-start gap-2 rounded-xl px-3 py-2.5 text-[13px]', f.level === 'good' ? 'bg-good-soft/60 text-ink-2' : 'bg-warn-soft/70 text-ink')}>
                {f.level === 'good' ? <CheckCircle2 size={15} className="text-good shrink-0 mt-0.5" /> : <CircleAlert size={15} className="text-warn shrink-0 mt-0.5" />}
                {f.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-[11px] text-ink-3">Scores come from an AI language model that compares meaning, not exact words. Use them as a guide; people make the final decision.</p>
    </div>
  )
}

// ------------------------------------------------------------------ risk

const riskTone = { low: 'bg-good-soft text-good', medium: 'bg-warn-soft text-warn', high: 'bg-bad-soft text-bad' }
export function RiskBadge({ risk }: { risk: Risk }) {
  return <span className={cx('inline-flex items-center gap-1 h-5 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap', riskTone[risk.level])}>{riskLabel[risk.level]} · {risk.score}</span>
}
