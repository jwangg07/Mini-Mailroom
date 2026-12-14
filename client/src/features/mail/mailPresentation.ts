const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const longDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const shortTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function displayDate(value: string, full = false, now = new Date()) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  if (full) return `${longDay.format(date)} · ${shortTime.format(date)}`
  if (date.toDateString() === now.toDateString()) return shortTime.format(date)
  return (date.getFullYear() === now.getFullYear() ? shortDay : longDay).format(date)
}

// For display only. The reply endpoint independently validates the address.
export function correspondent(header: string) {
  const value = header.trim()
  const match = /^(?:"([^"]+)"\s*|([^<>,]*))<([^<>]+)>$/.exec(value)
  const address = match?.[3].trim()
  const name = (match?.[1] ?? match?.[2])?.trim() || address || value
  const first = name.codePointAt(0)
  const initial = first ? String.fromCodePoint(first).toLocaleUpperCase() : '?'
  let hash = 0
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return { name, address, initial, tone: hash % 6 }
}

const symbols: Record<string, string> = {
  '&amp;': '&', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ',
}

export function snippetText(text: string) {
  return text.replace(/&(?:amp|quot|#39|#x27|lt|gt|nbsp);/g, entity => symbols[entity])
}

export function gmailUrl(id: string) {
  return `https://mail.google.com/mail/#all/${encodeURIComponent(id)}`
}

export function fileSize(bytes: number | null) {
  if (bytes === null || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${Math.ceil(bytes / 1024)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

// Keep unmatched punctuation out of a URL without trimming balanced parentheses.
// Bound the number of links so a very large message stays cheap to render.
export function textLinks(text: string) {
  const links = []
  for (const match of text.matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
    const value = match[0]
    let end = value.length
    while (end && ".,;:!?'".includes(value[end - 1])) end--
    if (value[end - 1] === ')' && !value.includes('(')) end--
    if (value[end - 1] === ']' && !value.includes('[')) end--
    const url = value.slice(0, end)
    if (!URL.canParse(url)) continue
    links.push({ start: match.index, url })
    if (links.length === 200) break
  }
  return links
}

// Collapse only a trailing quote. Keep inline answers and forwarded messages visible.
export function splitQuote(body: string) {
  const lines = body.split(/\r?\n/)
  let end = lines.length
  let quotedLines = 0
  while (end > 0) {
    const line = lines[end - 1].trimStart()
    if (line.startsWith('>')) quotedLines++
    else if (line) break
    end--
  }
  if (quotedLines < 2 || !end) return { text: body }
  if (/^On .+wrote:\s*$/.test(lines[end - 1])) end--
  const text = lines.slice(0, end).join('\n').trimEnd()
  return text ? { text, quote: lines.slice(end).join('\n').trim() } : { text: body }
}
