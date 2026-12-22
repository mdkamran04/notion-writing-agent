export type Length = 'auto' | 'brief' | 'detailed'
export type Mode = 'standard' | 'visual' | 'research'
type Chart = { title: string; points: { label: string; value: number }[] }
export type Stage = 'planning' | 'writing' | 'saving'
export type Page = { title: string; url: string }
type Reply = { success: true; page: Page } | { success: false; error: string }

function readResult(data: Record<string, unknown>): Reply {
  if (data.success === true && typeof data.url === 'string' && /^https:\/\/notion\.so\/[a-f0-9]{32}$/i.test(data.url)) {
    return { success: true, page: { url: data.url, title: typeof data.title === 'string' ? data.title : 'Your Notion page' } }
  }
  if (data.success === false && typeof data.error === 'string' && data.error) {
    return { success: false, error: data.error }
  }
  throw new Error('Invalid generation response')
}

export async function generate(prompt: string, mode: Mode, length: Length, chart: Chart | undefined, onStage: (stage: Stage) => void): Promise<Reply> {
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
    body: JSON.stringify({ prompt, mode, length, chart }),
  })
  // Validation errors and older servers use a single JSON response.
  if (!response.headers.get('content-type')?.includes('application/x-ndjson')) {
    return readResult(await response.json())
  }

  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  while (true) {
    const { value, done } = await reader.read()
    const lines = (pending + (value ?? '')).split('\n')
    pending = done ? '' : lines.pop()!
    for (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.stage === 'planning' || event.stage === 'writing' || event.stage === 'saving') {
        onStage(event.stage)
      } else {
        return readResult(event)
      }
    }
    if (done) throw new Error('Generation stream interrupted')
  }
}
