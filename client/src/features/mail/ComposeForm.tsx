import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { FormEvent, Ref } from 'react'
import { MailIcon } from './MailIcon'
import { sendFailure, sendMail } from './api'
import type { MailDraft } from './types'

export type ComposeFormHandle = { loadDraft: (draft: MailDraft) => boolean }

export default function ComposeForm({ open, onClose, onSent, ref }: {
  open: boolean
  onClose?: () => void
  onSent?: () => void
  ref?: Ref<ComposeFormHandle>
}) {
  const [draft, setDraft] = useState<MailDraft>({
    to: '',
    subject: '',
    body: '',
  })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // A ref blocks a second submit before React renders the disabled fieldset.
  const sendingRequest = useRef(false)
  const recipient = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) recipient.current?.focus()
  }, [open])
  useImperativeHandle(ref, () => ({
    loadDraft(nextDraft) {
      if (sendingRequest.current) return false
      const hasDraft = draft.to || draft.subject || draft.body
      if (hasDraft && !window.confirm('Replace the email currently in your compose form?')) {
        return false
      }
      setDraft(nextDraft)
      setError('')
      setNotice('')
      if (open) recipient.current?.focus()
      return true
    },
  }), [draft, open])

  function edit(field: keyof MailDraft, value: string) {
    setDraft({ ...draft, [field]: value })
    setNotice('')
    setError('')
  }

  async function sendDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sendingRequest.current) return
    sendingRequest.current = true
    setSending(true)
    setError('')
    setNotice('')
    try {
      await sendMail(draft)
      setDraft({ to: '', subject: '', body: '' })
      setNotice('Message sent.')
      onSent?.()
    } catch (reason) {
      setError(sendFailure(reason))
    } finally {
      sendingRequest.current = false
      setSending(false)
    }
  }

  return (
    <form id="mail-compose" className="compose" hidden={!open} onSubmit={(event) => void sendDraft(event)}>
      {onClose && <div className="compose-heading">
        <h2>New message</h2>
        <button className="secondary" type="button" onClick={onClose}>Close</button>
      </div>}
      <fieldset disabled={sending}>
        <label htmlFor="recipient">To</label>
        <input
          id="recipient"
          ref={recipient}
          type="email"
          placeholder="Recipient email"
          required
          value={draft.to}
          onChange={event => edit('to', event.target.value)}
        />
        <label htmlFor="subject">Subject</label>
        <input
          id="subject"
          maxLength={998}
          placeholder="Add a subject"
          value={draft.subject}
          onChange={event => edit('subject', event.target.value)}
        />
        <label htmlFor="body">Message</label>
        <textarea
          id="body"
          required
          rows={8}
          placeholder="Write your message…"
          maxLength={100000}
          value={draft.body}
          onChange={event => edit('body', event.target.value)}
        />
        <div className="composer-actions">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="letter-button" type="submit">
            <MailIcon name="sent" />{sending ? 'Sending…' : 'Send email'}
          </button>
          {notice && <span className="sent-notice" role="status"><MailIcon name="check" />{notice}</span>}
          {(draft.to || draft.subject || draft.body) && (
            <button type="button" className="mail-tool trash-tool" aria-label="Discard draft" title="Discard draft"
              onClick={() => {
                if (!window.confirm('Discard this message?')) return
                setDraft({ to: '', subject: '', body: '' })
                setError('')
                setNotice('')
                recipient.current?.focus()
              }}>
              <MailIcon name="trash" />
            </button>
          )}
        </div>
      </fieldset>
    </form>
  )
}
