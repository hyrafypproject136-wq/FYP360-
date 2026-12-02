import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BookOpen, Download, ExternalLink, Plus, Search, Sparkles, Trash2, Upload } from 'lucide-react'
import { useAdminData } from '../../admin/AdminData'
import { addArchive, deleteArchive, embedArchive, loadArchive, parseArchiveCsv, type ArchiveRow } from '../../lib/nlpApi'
import { errorMessage } from '../../lib/supabase'
import { downloadText } from '../../marks/shared'
import { Button, EmptyState, ErrorBox, Field, Modal, ModalActions, Panel, Spinner, cx, inputCls, textareaCls, useAsync } from '../../components/ui'
import { ProgressBar, StatTile } from '../../components/kiet'
import { PageHeader } from '../../layouts/WindowFrame'

const TEMPLATE = 'title,summary,domain,tech,year,institution,source_url\n"Smart attendance with face recognition","Camera marks class attendance automatically and emails reports.","Computer vision","Python;OpenCV",2024,"KIET",\n'

function AddDialog({ onClose, onDone }: { onClose: () => void; onDone: (n: number) => void }) {
  const [f, setF] = useState({ title: '', summary: '', domain: '', tech: '', year: '', institution: 'KIET', source_url: '' })
  const { error, busy, attempt } = useAsync()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = await attempt(() =>
      addArchive([{ title: f.title, summary: f.summary, domain: f.domain, tech: f.tech.split(/[,;]/).map((x) => x.trim()).filter(Boolean), year: Number(f.year) || null, institution: f.institution, source_url: f.source_url || null }]),
    )
    if (n !== undefined) onDone(n)
  }
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <Modal title="Add a past project" onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorBox message={error} />
        <Field label="Title"><input required minLength={3} maxLength={250} value={f.title} onChange={set('title')} className={inputCls} /></Field>
        <Field label="Short summary" hint="One or two sentences. The AI compares new ideas with this text."><textarea rows={3} maxLength={2000} value={f.summary} onChange={set('summary')} className={textareaCls} /></Field>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Domain"><input maxLength={80} value={f.domain} onChange={set('domain')} className={inputCls} /></Field>
          <Field label="Year"><input type="number" min={1990} max={2100} value={f.year} onChange={set('year')} className={inputCls} /></Field>
          <Field label="Institution"><input maxLength={120} value={f.institution} onChange={set('institution')} className={inputCls} /></Field>
        </div>
        <Field label="Technologies" hint="Separate with commas."><input value={f.tech} onChange={set('tech')} className={inputCls} /></Field>
        <Field label="Source link (optional)"><input type="url" value={f.source_url} onChange={set('source_url')} className={inputCls} /></Field>
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add project'}</Button>
        </ModalActions>
      </form>
    </Modal>
  )
}

export default function ArchivePage() {
  const { toast } = useAdminData()
  const [rows, setRows] = useState<ArchiveRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [inst, setInst] = useState('all')
  const [adding, setAdding] = useState(false)
  const [embedding, setEmbedding] = useState<{ done: number; total: number } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const load = () => loadArchive().then(setRows, (e) => setError(errorMessage(e)))
  useEffect(() => {
    load()
  }, [])

  const institutions = useMemo(() => [...new Set((rows ?? []).map((r) => r.institution).filter(Boolean))].sort(), [rows])
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((r) => (inst === 'all' || r.institution === inst) && (!q || `${r.title} ${r.summary} ${r.domain} ${r.tech.join(' ')}`.toLowerCase().includes(q)))
  }, [rows, query, inst])
  const missing = (rows ?? []).filter((r) => !r.has_vector).length

  // The free model handles a few projects per call, so vectors are made in small batches.
  const generate = async () => {
    const total = missing
    setEmbedding({ done: 0, total })
    try {
      let done = 0
      for (;;) {
        const r = await embedArchive(6)
        done += r.done
        setEmbedding({ done, total })
        if (!r.remaining || !r.done) break
      }
      toast('AI vectors are ready. New proposals are now compared with these projects.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setEmbedding(null)
      load()
    }
  }

  const importCsv = async (f: File) => {
    setError(null)
    try {
      const parsed = parseArchiveCsv(await f.text())
      if (!parsed.length) throw new Error('No rows found in the file.')
      const n = await addArchive(parsed)
      toast(`${n} project${n === 1 ? '' : 's'} added (${parsed.length - n} already in the archive). Now generate AI vectors.`)
      load()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <>
      <PageHeader
        title="Past projects"
        subtitle="The archive the AI compares new proposals with. It was filled from public FYP lists of Pakistani universities (titles with short summaries in our own words, with source links). Add KIET's own past projects by CSV."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={() => downloadText('fyp-archive-template.csv', TEMPLATE)}>CSV template</Button>
            <Button variant="secondary" icon={Upload} onClick={() => file.current?.click()}>Import CSV</Button>
            <Button icon={Plus} onClick={() => setAdding(true)}>Add project</Button>
            <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = '' }} />
          </>
        }
      />
      <ErrorBox message={error} />
      {!rows ? (
        <Spinner />
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-6">
            <StatTile label="Past projects" value={rows.length} icon={BookOpen} />
            <StatTile label="Ready for AI" value={rows.length - missing} note={missing ? `${missing} waiting` : 'all ready'} valueTone={missing ? 'warn' : 'good'} icon={Sparkles} tone="green" />
            <StatTile label="Institutions" value={institutions.length} icon={BookOpen} tone="navy" />
          </section>

          {(missing > 0 || embedding) && (
            <Panel className="mb-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium text-primary">{embedding ? `Generating AI vectors… ${embedding.done} of ${embedding.total}` : `${missing} project${missing === 1 ? ' is' : 's are'} not ready for the AI yet`}</div>
                  <p className="text-[13px] text-ink-3">The free Supabase model reads each project and stores its meaning, so similarity works.</p>
                  {embedding && <div className="mt-3"><ProgressBar value={embedding.total ? (embedding.done / embedding.total) * 100 : 0} label="AI vectors" /></div>}
                </div>
                {!embedding && <Button icon={Sparkles} onClick={generate}>Generate AI vectors</Button>}
              </div>
            </Panel>
          )}

          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, summary, domain or technology" aria-label="Search past projects" className={cx(inputCls, 'pl-10 h-11 bg-card')} />
            </div>
            <select value={inst} onChange={(e) => setInst(e.target.value)} className={cx(inputCls, 'h-11 bg-card md:w-64')} aria-label="Institution">
              <option value="all">All institutions</option>
              {institutions.map((i) => <option key={i}>{i}</option>)}
            </select>
          </div>

          {shown.length === 0 ? (
            <Panel><EmptyState icon={BookOpen} title="No past projects match" /></Panel>
          ) : (
            <Panel padded={false}>
              <ul className="divide-y divide-card-border">
                {shown.slice(0, 300).map((r) => (
                  <li key={r.id} className="px-6 py-3.5 flex items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-medium text-primary">{r.title}</span>
                        {!r.has_vector && <span className="px-2 py-0.5 rounded-full bg-warn-soft text-warn text-[11px] font-semibold">No AI vector</span>}
                      </div>
                      {r.summary && <p className="text-[13px] text-ink-2 mt-0.5">{r.summary}</p>}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[12px] text-ink-3">
                        <span>{[r.institution, r.year].filter(Boolean).join(' · ')}</span>
                        {r.domain && <span className="px-2 py-0.5 rounded-md bg-kiet-cyan-soft text-primary">{r.domain}</span>}
                        {r.source_url && <a href={r.source_url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-kiet-orange">Source <ExternalLink size={12} /></a>}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      aria-label={`Delete ${r.title}`}
                      onClick={async () => {
                        if (!window.confirm(`Remove "${r.title}" from the archive?`)) return
                        try {
                          await deleteArchive(r.id)
                          load()
                        } catch (e) {
                          setError(errorMessage(e))
                        }
                      }}
                    />
                  </li>
                ))}
              </ul>
              {shown.length > 300 && <p className="px-6 py-3 text-[12px] text-ink-3 border-t border-card-border">Showing the first 300. Search to narrow the list.</p>}
            </Panel>
          )}
        </>
      )}
      {adding && <AddDialog onClose={() => setAdding(false)} onDone={(n) => { setAdding(false); toast(n ? 'Project added. Generate its AI vector below.' : 'That title is already in the archive.'); load() }} />}
    </>
  )
}
