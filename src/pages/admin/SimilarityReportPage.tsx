import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer, UsersRound } from 'lucide-react'
import { membersOf, profileName, useAdminData } from '../../admin/AdminData'
import { loadArchiveByIds, simLabel, simLevel, simLimits, type ArchiveRow } from '../../lib/nlpApi'
import { loadProposals, type ProposalEvent } from '../../lib/proposalsApi'
import { Button, EmptyState, cx, formatDate } from '../../components/ui'
import { LogoMark } from '../../components/Brand'
import { brand } from '../../config/brand'

type ArchiveInfo = Pick<ArchiveRow, 'id' | 'title' | 'institution' | 'year' | 'source_url'>
const levelCls = { original: 'text-good', similar: 'text-warn', high: 'text-bad' }

/** Printable similarity report for one group (use the browser's "Save as PDF"). */
export default function SimilarityReportPage() {
  const { groupId } = useParams()
  const { data } = useAdminData()
  const [archive, setArchive] = useState<Record<string, ArchiveInfo>>({})
  const [events, setEvents] = useState<ProposalEvent[]>([])
  const group = data.groups.find((g) => g.id === groupId)
  const proposals = data.proposals.filter((p) => p.group_id === groupId).sort((a, b) => a.slot - b.slot)
  const analyses = data.analyses.filter((a) => a.group_id === groupId)

  useEffect(() => {
    const ids = [...new Set(analyses.flatMap((a) => a.matches.filter((m) => m.kind === 'archive').map((m) => m.ref_id)))]
    loadArchiveByIds(ids).then((rows) => setArchive(Object.fromEntries(rows.map((r) => [r.id, r]))), () => {})
    if (groupId) loadProposals(groupId).then((r) => setEvents(r.events), () => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, data])

  if (!group) return <EmptyState icon={UsersRound} title="Group not found"><Link to="/admin/proposals" className="text-accent">Back</Link></EmptyState>
  const limits = simLimits(data.settings)
  const approval = events.find((e) => e.action === 'approved')
  const label = (pid: string) => {
    const p = data.proposals.find((x) => x.id === pid)
    const g = p && data.groups.find((x) => x.id === p.group_id)
    return p && g ? `${g.code} · Idea ${p.slot}: ${p.title}` : 'Another group’s proposal'
  }

  return (
    <div className="max-w-[900px] mx-auto">
      <div className="no-print flex items-center justify-between gap-3 mb-5">
        <Link to={`/admin/proposals/${group.id}`} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-kiet-orange"><ArrowLeft size={15} /> Proposal decision</Link>
        <Button icon={Printer} onClick={() => window.print()}>Print / Save as PDF</Button>
      </div>

      <article className="bg-card border border-card-border rounded-[20px] p-8 print:border-0 print:p-0 print:rounded-none">
        <header className="flex items-start justify-between gap-4 pb-5 border-b border-card-border">
          <div className="flex items-center gap-3">
            <LogoMark size={40} />
            <div>
              <div className="text-[18px] font-semibold text-primary">{brand.appName} · Similarity report</div>
              <div className="text-[12px] text-ink-3">{data.settings.department_name} · {data.settings.university_name || brand.university}</div>
            </div>
          </div>
          <div className="text-right text-[12px] text-ink-3">Generated {formatDate(new Date().toISOString())}</div>
        </header>

        <section className="grid sm:grid-cols-2 gap-x-8 gap-y-2 py-5 text-[13px] border-b border-card-border">
          <div><span className="text-ink-3">Group: </span><span className="font-medium text-primary">{group.code} · {group.name}</span></div>
          <div><span className="text-ink-3">Supervisor: </span>{profileName(data, group.supervisor_id) ?? '—'}</div>
          <div className="sm:col-span-2"><span className="text-ink-3">Members: </span>{membersOf(data, group.id).map((m) => `${m.full_name} (${m.student_id})`).join(', ') || '—'}</div>
          <div><span className="text-ink-3">Proposal status: </span>{group.proposal_status.replace(/_/g, ' ')}</div>
          <div><span className="text-ink-3">Limits: </span>similar from {limits.medium}%, too similar from {limits.high}%</div>
        </section>

        {proposals.map((p) => {
          const a = analyses.find((x) => x.proposal_id === p.id)
          const lvl = a ? simLevel(a.max_score, data.settings) : null
          return (
            <section key={p.id} className="py-5 border-b border-card-border break-inside-avoid">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="eyebrow text-[10px] text-kiet-orange">Idea {p.slot}{p.id === group.approved_proposal_id ? ' · approved' : p.recommended ? ' · recommended by supervisor' : ''}</div>
                  <h2 className="text-[16px] font-semibold text-primary">{p.title}</h2>
                  <div className="text-[12px] text-ink-3">{[p.project_type, p.domain].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="text-right shrink-0">
                  {a && lvl ? (
                    <>
                      <div className={cx('text-[26px] font-semibold leading-none', levelCls[lvl])}>{a.max_score}%</div>
                      <div className={cx('text-[12px] font-semibold', levelCls[lvl])}>{simLabel[lvl]}</div>
                    </>
                  ) : (
                    <div className="text-[12px] text-ink-3">Not checked</div>
                  )}
                </div>
              </div>
              {a && (
                <>
                  <table className="w-full text-[12px] mt-3">
                    <thead><tr className="text-left text-ink-3 border-b border-card-border"><th className="py-1.5 font-medium">Closest project</th><th className="py-1.5 font-medium">Source</th><th className="py-1.5 font-medium">Shared terms</th><th className="py-1.5 font-medium text-right">Similarity</th></tr></thead>
                    <tbody>
                      {a.matches.map((m) => {
                        const ar = m.kind === 'archive' ? archive[m.ref_id] : undefined
                        return (
                          <tr key={m.ref_id} className="border-b border-card-border/60 align-top">
                            <td className="py-1.5 pr-3 text-primary">{m.kind === 'archive' ? ar?.title ?? m.title : label(m.ref_id)}</td>
                            <td className="py-1.5 pr-3 text-ink-2">{m.kind === 'archive' ? [ar?.institution, ar?.year].filter(Boolean).join(' ') || 'Archive' : 'This year'}</td>
                            <td className="py-1.5 pr-3 text-ink-2">{m.shared.join(', ') || '—'}</td>
                            <td className={cx('py-1.5 text-right font-semibold', levelCls[simLevel(m.score, data.settings)])}>{m.score}%</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {a.keywords.length > 0 && <p className="text-[12px] text-ink-3 mt-2">Key terms: {a.keywords.join(', ')}</p>}
                  <p className="text-[11px] text-ink-3 mt-1">Checked {formatDate(a.analyzed_at)}</p>
                </>
              )}
            </section>
          )
        })}

        <section className="pt-5 text-[13px]">
          <h3 className="text-[14px] font-semibold text-primary mb-1">Coordinator decision</h3>
          {approval ? (
            <p>Approved on {formatDate(approval.created_at)}{approval.comment ? <> with the note: “{approval.comment}”</> : ' with no note.'}</p>
          ) : (
            <p className="text-ink-3">No decision yet.</p>
          )}
          <p className="text-[11px] text-ink-3 mt-4">Similarity is measured by an AI language model (gte-small) that compares the meaning of the texts, against this year's proposals and an archive of past FYPs. It is a guide for reviewers, not proof of copying.</p>
        </section>
      </article>
    </div>
  )
}
