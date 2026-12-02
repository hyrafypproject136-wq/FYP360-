import { useEffect, useState } from 'react'
import { Download, ExternalLink, FileText } from 'lucide-react'
import { formatBytes, signedUrl, type Submission } from '../lib/workflowApi'
import { errorMessage } from '../lib/supabase'
import { Button, ErrorBox, Modal, Spinner, formatDate } from './ui'

/** Shows an uploaded PDF or picture inside the page; other files get a download button. */
export function FilePreview({ file, title, onClose }: { file: Submission; title: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    signedUrl(file.file_path).then(
      (u) => live && setUrl(u),
      (e) => live && setError(errorMessage(e)),
    )
    return () => {
      live = false
    }
  }, [file.file_path])
  const pdf = file.mime_type === 'application/pdf'
  const image = file.mime_type.startsWith('image/')

  return (
    <Modal title={title} onClose={onClose} wide="xl">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface border border-card-border px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-kiet-cyan-soft text-accent grid place-items-center shrink-0"><FileText size={18} /></span>
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-primary truncate">{file.file_name}</div>
              <div className="text-[12px] text-ink-3">Version {file.version} · {formatBytes(file.file_size)} · {formatDate(file.submitted_at)}</div>
            </div>
          </div>
          {url && (
            <div className="flex gap-2">
              <a href={url} target="_blank" rel="noreferrer noopener"><Button variant="secondary" size="sm" icon={ExternalLink}>Open in new tab</Button></a>
              <a href={url} download={file.file_name}><Button size="sm" icon={Download}>Download</Button></a>
            </div>
          )}
        </div>
        <ErrorBox message={error} />
        {!url && !error && <Spinner label="Opening file…" />}
        {url && pdf && <iframe title={file.file_name} src={url} className="w-full h-[65vh] rounded-xl border border-card-border bg-white" />}
        {url && image && <img src={url} alt={file.file_name} className="max-h-[65vh] mx-auto rounded-xl border border-card-border" />}
        {url && !pdf && !image && <p className="text-[13px] text-ink-3 text-center py-6">This file type cannot be shown here. Use Download to open it.</p>}
      </div>
    </Modal>
  )
}
