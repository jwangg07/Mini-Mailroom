import { useLayoutEffect, useRef, useState } from 'react'
import { DensityTool, MailIcon, MailTool } from './MailIcon'
import { correspondent, displayDate, snippetText } from './mailPresentation'
import { ReplyStatus } from './ReplyBox'
import { MailAvatar } from './MailAvatar'
import type { InboxPage, MailFolder, MailSummary } from './types'
import type { MessageAction } from './useMessageReader'

type RowAction = (id: string, action: MessageAction) => void

type InboxProps = {
  page: InboxPage
  pageToken: string
  pageNumber: number
  loading: boolean
  updating: boolean
  activeId?: string
  error: string
  refreshInbox: () => void
  showOlderMessages: () => void
  showNewerMessages: () => void
  onOpenMessage: (id: string) => Promise<void>
  onAction: RowAction
  title?: string
  folder?: MailFolder
  inRoom?: boolean
  collapsed: boolean
  toggleDensity: () => void
  unreadOnly?: boolean
  showRecipients?: boolean
  emptyMessage?: string
}

function MessageActions({ mail, folder, busy, onAction }: {
  mail: MailSummary; folder: MailFolder; busy: boolean; onAction: RowAction
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const subject = mail.subject || '(No subject)'
  const inTrash = folder === 'trash'
  function act(action: MessageAction) {
    setOpen(false)
    onAction(mail.id, action)
  }

  return (
    <div className="row-tools" role="group" aria-label={`Actions for ${subject}`} data-open={open}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          setOpen(false)
          trigger.current?.focus()
        }
      }}>
      <MailTool icon="star" className="star-tool" aria-pressed={mail.starred}
        label={`${mail.starred ? 'Unstar' : 'Star'} · ${subject}`} busy={busy}
        onClick={() => act({ id: 'STARRED', applied: !mail.starred })} />
      <MailTool icon={open ? 'close' : 'more'} className="row-more" label={`Quick actions · ${subject}`}
        ref={trigger} aria-expanded={open} onClick={() => {
          trigger.current?.focus({ preventScroll: true })
          setOpen(!open)
        }} />
      <div className="quick-actions" onPointerDown={event => {
        // Keep the trigger focused until a touch action fires, including
        // in browsers where tapping a button first blurs the trigger.
        if (open) event.preventDefault()
      }}>
        {folder === 'inbox' && <MailTool icon="archive" label="Archive" onClick={() => act('archive')} busy={busy} />}
        <MailTool icon={inTrash ? 'restore' : 'trash'} className={inTrash ? '' : 'trash-tool'}
          label={inTrash ? 'Restore from Trash' : 'Move to Trash'}
          onClick={() => act(inTrash ? 'restore' : 'trash')} busy={busy} />
        <MailTool icon={mail.unread ? 'read' : 'unread'} label={mail.unread ? 'Mark as read' : 'Mark as unread'}
          onClick={() => act({ id: 'UNREAD', applied: !mail.unread })} busy={busy} />
      </div>
    </div>
  )
}

export default function Inbox({
  page, pageToken, pageNumber, loading, updating, activeId, error, refreshInbox,
  showOlderMessages, showNewerMessages, onOpenMessage, onAction, title = 'Inbox', folder = 'inbox',
  inRoom = false, collapsed, toggleDensity, unreadOnly = false, showRecipients = false, emptyMessage,
}: InboxProps) {
  const list = useRef<HTMLUListElement>(null)
  const focusedRow = useRef<{ id: string; index: number } | null>(null)

  useLayoutEffect(() => {
    const row = focusedRow.current
    if (!row || page.messages.some(message => message.id === row.id)) return
    focusedRow.current = null
    // Keep keyboard navigation in the list when an action removes its row.
    if (document.activeElement === document.body) {
      const index = Math.min(row.index, page.messages.length - 1)
      list.current?.querySelectorAll<HTMLButtonElement>('.message-row')[index]?.focus()
    }
  }, [page.messages])

  return (
    <>
      {!inRoom && <div className="mail-toolbar inbox-toolbar">
        <h2>{title}</h2>
        <DensityTool collapsed={collapsed} toggleDensity={toggleDensity} />
        <MailTool icon="refresh" label="Refresh" busy={loading || updating} onClick={refreshInbox} />
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      {loading && page.messages.length === 0 && <p className="inbox-status" role="status">Loading messages…</p>}
      {!loading && !error && page.messages.length === 0 && (
        <div className="inbox-status empty-mail" role="status">
          <MailIcon name="read" />
          {emptyMessage ?? (unreadOnly ? 'No unread messages.' : title === 'Inbox' ? 'Your inbox is empty.' : `No ${title.toLowerCase()} messages.`)}
        </div>
      )}
      {page.messages.length > 0 && (
        <ul ref={list} className="message-list" data-collapsed={collapsed} aria-label={title} aria-busy={loading}>
          {page.messages.map((mail, index) => {
            const header = showRecipients ? mail.to ?? '' : mail.from
            const name = correspondent(header).name || (showRecipients ? 'No recipient' : 'Unknown sender')
            const subject = mail.subject || '(No subject)'
            return (
              <li key={mail.id} className="message-item"
                onFocus={() => { focusedRow.current = { id: mail.id, index } }}>
                <button
                  type="button"
                  id={inRoom ? `room-message-${mail.id}` : undefined}
                  className={mail.unread ? 'message-row unread' : 'message-row'}
                  disabled={updating}
                  aria-current={mail.id === activeId ? 'true' : undefined}
                  onClick={() => void onOpenMessage(mail.id)}
                >
                  {!collapsed && <MailAvatar header={header} />}
                  <span className="message-from" title={header}>
                    {mail.unread && <span className="sr-only">Unread </span>}
                    {showRecipients && mail.to && 'To '}{name}
                  </span>
                  <span className="message-subject">{collapsed && <ReplyStatus id={mail.id} />}{subject}</span>
                  {!collapsed && <span className="message-snippet">
                    <ReplyStatus id={mail.id} />{snippetText(mail.snippet)}
                  </span>}
                  <span className="message-date" title={mail.date}>{displayDate(mail.date)}</span>
                </button>
                <MessageActions mail={mail} folder={folder} busy={loading || updating} onAction={onAction} />
              </li>
            )
          })}
        </ul>
      )}
      {(page.nextPageToken || pageToken) && (
        <nav className="mail-toolbar inbox-pagination" aria-label="Message pages">
          {pageNumber > 2 && (
            <button type="button" className="first-page" disabled={loading || updating} onClick={refreshInbox}>
              Newest
            </button>
          )}
          <MailTool icon="previous" label="Newer messages" disabled={!pageToken} busy={loading || updating} onClick={showNewerMessages} />
          <span>Page {pageNumber}</span>
          <MailTool icon="next" label="Older messages" disabled={!page.nextPageToken} busy={loading || updating} onClick={showOlderMessages} />
        </nav>
      )}
    </>
  )
}
