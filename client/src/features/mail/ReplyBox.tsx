import { createContext, useContext, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { sendFailure, sendReply } from './api'
import { MailIcon, MailTool } from './MailIcon'

type Draft = { body: string, sending?: boolean, error?: string, sent?: boolean }
type Replies = {
  drafts: Record<string, Draft>
  edit: (key: string, draft: Draft) => void
  send: (key: string, id: string, to: string, body: string) => void
}

const RepliesContext = createContext<Replies | null>(null)

// One provider per signed-in mailbox. Keep unfinished replies and pending
// sends across panel switches, without storing private text in the browser.
export function ReplyProvider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const pending = useRef(new Set<string>())

  function edit(key: string, draft: Draft) {
    setDrafts(previous => ({ ...previous, [key]: draft }))
  }

  async function send(key: string, id: string, to: string, body: string) {
    if (pending.current.has(key) || !body.trim()) return
    pending.current.add(key)
    edit(key, { body, sending: true })
    try {
      await sendReply(id, to, body)
      edit(key, { body: '', sent: true })
    } catch (reason) {
      edit(key, { body, error: sendFailure(reason) })
    } finally {
      pending.current.delete(key)
    }
  }

  return <RepliesContext.Provider value={{ drafts, edit, send }}>{children}</RepliesContext.Provider>
}

// Show progress in the folder without exposing the reply body in the snippet.
export function ReplyStatus({ id }: { id: string }) {
  const replies = useContext(RepliesContext)
  if (!replies) return null
  const key = Object.keys(replies.drafts).find(key => key.startsWith(id + ':') && replies.drafts[key].body)
  if (!key) return null
  const draft = replies.drafts[key]
  return <span className="reply-status">{draft.sending ? 'Sending…' : draft.error ? 'Review reply' : 'Draft'} · </span>
}

export default function ReplyBox({ id, to }: { id: string, to: string }) {
  const replies = useContext(RepliesContext)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  if (!replies) return null
  const key = `${id}:${to}`
  const draft = replies.drafts[key] ?? { body: '' }

  function collapse() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    replies?.send(key, id, to, draft.body)
    collapse()
  }

  if (!open) {
    return (
      <div className="reply-summary">
        <button className="letter-button" type="button" aria-disabled={draft.sending} ref={trigger}
          onClick={() => {
            if (draft.sending) return
            setOpen(true)
            requestAnimationFrame(() => input.current?.focus())
          }}>
          <MailIcon name="reply" />
          {draft.sending ? 'Sending…' : draft.body ? 'Resume reply' : 'Reply'}
        </button>
        {draft.sent && <span className="sent-notice" role="status"><MailIcon name="check" />Sent</span>}
        {draft.error && <span role="alert">{draft.error}</span>}
      </div>
    )
  }
  return (
    <form className="reply-form" onSubmit={submit} onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault()
        collapse()
      }
    }}>
      <div className="reply-heading">
        <MailIcon name="reply" />
        <span>To <bdi>{to}</bdi></span>
        <MailTool label="Collapse reply" icon="down" onClick={collapse} />
      </div>
      <textarea ref={input} rows={4} placeholder="Write a reply…" aria-label="Your reply"
        maxLength={100000} required value={draft.body} disabled={draft.sending}
        onChange={event => replies.edit(key, { body: event.target.value })} />
      {draft.error && <p role="alert">{draft.error}</p>}
      <div className="reply-controls">
        <button type="submit" className="letter-button" disabled={draft.sending || !draft.body.trim()}>
          <MailIcon name="sent" />Send reply
        </button>
        <MailTool icon="trash" label="Discard reply" disabled={draft.sending} onClick={() => {
          if (draft.body && !window.confirm('Discard this reply?')) return
          replies.edit(key, { body: '' })
          collapse()
        }} />
      </div>
    </form>
  )
}
