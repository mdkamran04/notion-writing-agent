import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, CircleAlert, Copy, LoaderCircle, X } from 'lucide-react'
import type { Page, Stage, Mode } from './generate'
import './generation.css'

const steps = [
  { id: 'planning', label: 'Plan the outline' },
  { id: 'writing', label: 'Write and format' },
  { id: 'saving', label: 'Save to Notion' },
]

function PageLink({ page }: { page: Page }) {
  const [copy, setCopy] = useState('Copy link')
  return <>
    <p className="page-title">{page.title}</p>
    <div className="page-actions">
      <a href={page.url} target="_blank" rel="noopener noreferrer">
        <img src="/marks/notion.svg" alt=""/> Open in Notion <ArrowUpRight size={18}/>
      </a>
      <button onClick={async () => {
        try {
          await navigator.clipboard.writeText(page.url)
          setCopy('Copied!')
        } catch {
          setCopy('Select link')
        }
      }}>
        {copy === 'Copied!' ? <Check size={16}/> : <Copy size={16}/>}
        <span aria-live="polite">{copy}</span>
      </button>
    </div>
    {copy === 'Select link' && <input readOnly aria-label="Notion link" value={page.url} onFocus={e => e.target.select()}/>}
  </>
}

interface Props {
  mode: Mode
  stage: Stage | null
  page: Page | null
  error: string
  dismiss: () => void
}

export function GenerationDialog({ mode, stage, page, error, dismiss }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const current = steps.findIndex(step => step.id === stage)
  useEffect(() => {
    const dialog = modal.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog className="progress-card" ref={modal} aria-labelledby="generation-title"
      onCancel={event => { event.preventDefault(); dismiss() }}>
      <button className="dismiss" onClick={dismiss} aria-label={stage ? 'Hide progress' : 'Close'}><X size={18}/></button>
      <div className="scene" aria-hidden="true">
        {stage ? <img className="sketch" src="/pencil.svg" alt=""/> : page ?
          <div className="celebrate">
            <img src="/page.svg" alt=""/>
            <span><Check strokeWidth={3}/></span>
          </div> : <CircleAlert size={50} color="#b94b2f"/>}
      </div>
      <h2 id="generation-title" aria-live="polite">
        {stage ? <>Creating your <em>page</em></> : page ? <>Your page is <em>ready!</em></> : 'Something went wrong'}
      </h2>
      {stage && <>
        <p className="sr-only" role="status">{steps[current].label}</p>
        <ol className="stages">
          {steps.map(({ id, label }, index) =>
            <li key={id} className={index < current ? 'done' : index === current ? 'active' : ''}
              aria-current={index === current ? 'step' : undefined}>
              <span>{index < current ? <Check size={15} strokeWidth={3}/> :
                index === current ? <LoaderCircle size={18} className="animate-spin"/> : index + 1}</span>
              {id === 'planning' && mode !== 'standard' ? (mode === 'research' ? 'Find sources and plan' : 'Find imagery and plan') :
                id === 'saving' && mode !== 'standard' ? 'Upload artwork and save' : label}
            </li>)}
        </ol>
        <button className="hide-progress" onClick={dismiss}>Hide progress</button>
      </>}
      {page && <PageLink page={page}/>}
      {error && <>
        <p role="alert">{error}</p>
        <button className="back" onClick={dismiss}>Back to prompt</button>
      </>}
    </dialog>
  )
}
