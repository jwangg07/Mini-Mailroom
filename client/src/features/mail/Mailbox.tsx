import { useEffect, useRef, useState } from 'react'
import AssistantChat from './AssistantChat'
import ComposeForm from './ComposeForm'
import type { ComposeFormHandle } from './ComposeForm'
import Inbox from './Inbox'
import MessageDetail from './MessageDetail'
import { ReplyProvider } from './ReplyBox'
import { useInbox } from './useInbox'
import { useMessageReader } from './useMessageReader'
import './mail.css'

export default function Mailbox() {
  const inbox = useInbox()
  const [listError, setListError] = useState('')
  const [composing, setComposing] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const inboxButton = useRef<HTMLButtonElement>(null)
  const composeButton = useRef<HTMLButtonElement>(null)
  const composeForm = useRef<ComposeFormHandle>(null)
  const assistantButton = useRef<HTMLButtonElement>(null)
  const readingPane = useRef<HTMLElement>(null)
  const {
    selected, labels, labelsError, retryLabels, openingId, updating, error,
    openMessage, closeMessage, updateMessage, updateRow, applyLabelUpdates,
  } = useMessageReader({
    onRemove: inbox.removeMessage,
    onLabels: inbox.syncLabels,
    onClose: () => requestAnimationFrame(() => inboxButton.current?.focus()),
  })

  const selectedId = selected?.id
  useEffect(() => {
    if (selectedId) readingPane.current?.focus({ preventScroll: true })
  }, [selectedId])

  return (
    <section
      className={`mailbox${selected || openingId ? ' is-reading' : ''}${assistantOpen ? ' has-assistant' : ''}`}
      aria-label="Your mail"
    >
      <nav className="mailbox-nav" aria-label="Mailbox">
        <button
          className="compose-button"
          ref={composeButton}
          onClick={() => setComposing(true)}
          aria-expanded={composing}
          aria-controls="mail-compose"
        >
          <span aria-hidden="true">+</span> Compose
        </button>
        <button
          className="inbox-button"
          ref={inboxButton}
          disabled={updating}
          onClick={closeMessage}
        >
          Inbox
        </button>
        <button
          className="assistant-toggle"
          ref={assistantButton}
          type="button"
          aria-expanded={assistantOpen}
          aria-controls="mail-assistant"
          onClick={() => setAssistantOpen((open) => !open)}
        >
          <span aria-hidden="true">✦</span> Assistant
        </button>
        <a href="/auth/google/login?reconnect=true&return_to_dev=true">Reconnect Gmail</a>
      </nav>
      <ReplyProvider>
        <section className="inbox-pane" aria-label="Inbox messages">
          <Inbox
            {...inbox}
            error={inbox.error || listError}
            activeId={selectedId ?? openingId ?? undefined}
            updating={updating}
            onOpenMessage={openMessage}
            onAction={(id, action) => {
              setListError('')
              void updateRow(id, action, setListError)
            }}
          />
        </section>
        <section className={error ? 'reading-pane has-error' : 'reading-pane'} aria-label="Reading pane" tabIndex={-1} ref={readingPane}>
          {error && <p className="error" role="alert">{error}</p>}
          {openingId && <p className="reading-status" role="status">Opening message…</p>}
          {selected ? (
            <MessageDetail
              key={selected.id}
              message={selected}
              labels={labels}
              labelsError={labelsError}
              onRetryLabels={retryLabels}
              updating={updating}
              onClose={closeMessage}
              onMove={action => void updateMessage(action)}
              onLabelChange={(id, applied) => void updateMessage({ id, applied })}
            />
          ) : !openingId && !error && (
            <p className="reading-status">Select an email to read it.</p>
          )}
        </section>
      </ReplyProvider>
      <AssistantChat
        open={assistantOpen}
        selected={selected}
        updating={updating}
        onClose={() => {
          setAssistantOpen(false)
          assistantButton.current?.focus()
        }}
        onUseDraft={(draft) => {
          if (!composeForm.current?.loadDraft(draft)) return false
          setAssistantOpen(false)
          setComposing(true)
          return true
        }}
        onChangeLabel={(messageId, labelId, applied, reportError) => {
          if (selected?.id === messageId) {
            return updateMessage({ id: labelId, applied }, reportError)
          }
          reportError('Open the email you want to update first.')
          return Promise.resolve(false)
        }}
        onLabelsUpdated={applyLabelUpdates}
        onOpenMessage={openMessage}
      />
      <ComposeForm ref={composeForm} open={composing} onClose={() => {
        setComposing(false)
        composeButton.current?.focus()
      }} />
    </section>
  )
}
