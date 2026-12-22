import { ChartColumn, FileText, Images, Telescope } from 'lucide-react'
import type { Mode } from './generate'

const options = [
  { id:'standard', title:'Standard', icon: FileText, description:'A clean, text-first page with headings and lists.' },
  { id:'visual', title:'Visual', icon: Images, description:'Illustrated cover, photos when available, callouts and tables.' },
  { id:'research', title:'Research', icon: Telescope, description:'Sources, tables and automatic charts when matching public data is available.' },
] as const

export function parseChart(text: string) {
  const [title, ...lines] = text.trim().split(/\r?\n/).map(line => line.trim())
  const points = lines.map(line => {
    const split = line.lastIndexOf(':')
    const label = line.slice(0,split).trim()
    const amount = line.slice(split+1).trim()
    return { label, value: split > 0 && /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(amount) ? Number(amount) : NaN }
  })
  if (!title || title.length > 90 || points.length < 2 || points.length > 12 ||
    points.some(p => !p.label || p.label.length > 40 || !Number.isFinite(p.value) || Math.abs(p.value) > 1e12)) return
  return { title, points }
}

interface Props {
  mode: Mode
  change: (mode: Mode) => void
  disabled: boolean
  data: string
  onData: (text: string) => void
}

export function Modes({mode, change, disabled, data, onData}: Props) {
  return <>
    <fieldset disabled={disabled} className="modes">
      <legend className="sr-only">Page style</legend>
      {options.map(({id, title, icon: Icon}) => <label key={id}>
        <input type="radio" name="mode" className="sr-only" checked={mode===id} onChange={()=>change(id)}/>
        <span><Icon size={16}/>{title}</span>
      </label>)}
    </fieldset>
    <p className="mode-note">{options.find(option=>option.id===mode)?.description}</p>
    {mode === 'visual' && <details className="chart-input">
      <summary><ChartColumn size={16}/> {data.trim() ? 'Edit chart data' : 'Add chart data'} <small>Optional</small></summary>
      <label>Enter a title with units, then 2–12 lines of label: number.
        <textarea value={data} disabled={disabled} onChange={e=>onData(e.target.value)} maxLength={900}
          placeholder={'Monthly orders (units)\nJanuary: 120\nFebruary: 175\nMarch: 210'}/>
      </label>
    </details>}
  </>
}
