import { useState, useRef } from 'react'

import { ArrowUpRight, BookOpen, CircleHelp, ClipboardList, Lightbulb, LoaderCircle, PenLine, Sparkles, X } from 'lucide-react'

import { generate, type Length, type Mode, type Stage, type Page } from './generate'
import { GenerationDialog } from './GenerationDialog'

import { Modes, parseChart } from './Modes'

const templates = [
  { name: 'Blog post', icon: PenLine, color: '#d96b32', text: 'Write a blog post about building a daily writing habit, with practical examples and a seven-day challenge.' },
  { name: 'Project plan', icon: ClipboardList, color: '#487bcc', text: 'Create a four-week project plan for launching a new website. Include milestones, owners, and a launch checklist.' },
  { name: 'Study guide', icon: BookOpen, color: '#378663', text: 'Build a beginner’s study guide to machine learning, with key terms, examples, and a short practice quiz.' },
  { name: 'Brainstorm', icon: Lightbulb, color: '#9861c7', text: 'Brainstorm ten creative ideas for a community event. Include a theme, target audience, and first step for each idea.' },
]

const brands = ['Notion', 'Groq', 'LangChain', 'LangGraph']

export default function App() {
  const help = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<Mode>('standard')
  const [length, setLength] = useState<Length>('auto')
  const [data, setData] = useState('')
  const [prompt, setPrompt] = useState('')
  const [stage, setStage] = useState<Stage | null>(null)
  const [visible, setVisible] = useState(false)
  const loading = stage !== null
  const [result, setResult] = useState<Page | null>(null)
  const [error, setError] = useState('')

  const handleGenerate = async () => {
    if (loading) return
    if (!prompt.trim()) {
      setError('Please enter a prompt')
      return
    }

    const chart = mode !== 'visual' || !data.trim() ? undefined : parseChart(data)
    if (mode === 'visual' && data.trim() && !chart) {
      setError('Check your chart. Add a title and 2–12 rows like January: 120, without commas or units in the numbers.')
      return
    }
    setVisible(true)
    setStage('planning')
    setError('')
    setResult(null)

    try {
      const reply = await generate(prompt, mode, length, chart, setStage)
      if (reply.success) {
        setResult(reply.page)
        setPrompt('')
        setData('')
      } else {
        setError(reply.error)
      }
    } catch {
      setError('Could not reach the agent. Check Notion before retrying.')
      setResult(null)
    } finally {
      setStage(null)
    }
  }

  return (
    <>
      <header>
        <a className="brand" href="./"><img src="/pencil.svg" alt="" />Draftly</a>
        <nav>
          <button onClick={() => help.current?.showModal()}><CircleHelp size={17}/>How it works</button>
          <a href="https://www.notion.so/" target="_blank" rel="noopener noreferrer">Open Notion <ArrowUpRight size={17}/></a>
        </nav>
      </header>
      <main>
        <section className="hero">
          <img className="art pencil" src="/pencil.svg" alt=""/>
          <img className="art page" src="/page.svg" alt=""/>
          <div className="eyebrow"><Sparkles size={16} fill="#ffc844"/> AI writing assistant</div>
          <h1>From idea to <em>Notion.
            <svg viewBox="0 0 240 22" aria-hidden="true"><path fill="#ffca36" d="M2 15Q91 -9 237 9L232 14Q120 6 8 22Z"/></svg>
          </em></h1>
          <p>Describe what you need and turn it into a beautifully structured Notion page.</p>
        </section>
        <form onSubmit={event => { event.preventDefault(); void handleGenerate() }}>
          <Modes mode={mode} disabled={loading} data={data} onData={value=>{setData(value); setError('')}}
            change={value=>{setMode(value); setError('')}}/>
          <textarea aria-label="Writing prompt" placeholder={mode === 'research' ? 'What topic should Draftly research?' : 'What would you like to write today?'} ref={input}
            maxLength={4000} disabled={loading} value={prompt}
            onChange={event => { setPrompt(event.target.value); setError(''); setResult(null) }}
            onKeyDown={event => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
                event.preventDefault()
                if (prompt.trim()) void handleGenerate()
              }
            }}/>
          <div className="toolbar">
            <label className="length-control">
              <img src="/marks/notion.svg" alt=""/>
              <select aria-label="Page length" disabled={loading} value={length} onChange={e=>setLength(e.target.value as Length)}>
                <option value="auto">Auto length</option>
                <option value="brief">Brief</option>
                <option value="detailed">Detailed</option>
              </select>
            </label>
            {prompt.length > 3500 && <small>{prompt.length}/4000</small>}
            <button className="generate" disabled={loading || !prompt.trim()}>
              {loading ? <LoaderCircle className="animate-spin" size={18}/> : <Sparkles size={18}/>}
              {loading ? 'Generating…' : 'Generate page'}
            </button>
          </div>
          {mode !== 'standard' && <p className="privacy">Draftly searches {mode === 'research' ? 'Wikipedia and OpenAlex' : 'Wikipedia'} using a topic from your prompt. Keep private details out.</p>}
        </form>
        {visible && <GenerationDialog mode={mode} stage={stage} page={result} error={error}
          dismiss={() => {
            setVisible(false)
            if (!loading) input.current?.focus()
          }}/>}
        {!visible && loading && <button type="button" className="show-progress" onClick={() => setVisible(true)}>Show progress</button>}
        {!visible && error && <p role="alert">{error}</p>}
        {!visible && result && <p role="status">Created <a href={result.url} target="_blank" rel="noopener noreferrer">{result.title || 'your page'} ↗</a></p>}
        <div className="ideas">
          {templates.map(({name, icon: Icon, color, text}) =>
            <button key={name} disabled={loading} onClick={() => {
              setPrompt(text)
              setResult(null)
              setError('')
              input.current?.focus()
            }}><Icon color={color} size={17}/>{name}</button>)}
        </div>
      </main>
      <footer>
        <div>Powered by</div>
        <ul>{brands.map(brand => <li key={brand}>
          {brand !== 'Groq' && <img src={`/marks/${brand.toLowerCase()}.svg`} alt=""/>}
          <img src={`/marks/${brand.toLowerCase()}-text.svg`} alt={brand}/>
        </li>)}</ul>
      </footer>
      <dialog ref={help} aria-labelledby="guide">
        <button aria-label="Close" onClick={() => help.current?.close()}><X/></button>
        <h2 id="guide">How it works</h2>
        <ol>
          <li>Choose Standard for text, Visual for illustrated pages, or Research for a sourced brief. Choose Detailed for a longer read. Research finds public chart data automatically. Visual accepts your own numbers.</li>
          <li>Click Generate page or press ⌘ / Ctrl + Enter. Groq receives your prompt and drafts the page.</li>
          <li>The agent saves a new page in the configured Notion database. Follow the link to edit it. Review citations and data before sharing.</li>
        </ol>
      </dialog>
    </>
  )
}
