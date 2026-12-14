import { MailIcon, MailTool } from './MailIcon'
import { correspondent, displayDate, snippetText } from './mailPresentation'
import { ReplyStatus } from './ReplyBox'
import SenderStamp from './SenderStamp'
import type { InboxPage, MailSummary } from './types'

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
  onStar?: (message: MailSummary) => void
  title?: string
  compact?: boolean
  unreadOnly?: boolean
  showRecipients?: boolean
  emptyMessage?: string
}

export default function Inbox({
  page, pageToken, pageNumber, loading, updating, activeId, error, refreshInbox,
  showOlderMessages, showNewerMessages, onOpenMessage, onStar, title = 'Inbox',
  compact = false, unreadOnly = false, showRecipients = false, emptyMessage,
}: InboxProps) {
  return (
    <>
      {!compact && <div className="mail-toolbar inbox-toolbar">
        <h2>{title}</h2>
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
        <ul className="message-list" aria-label={title} aria-busy={loading}>
          {page.messages.map(mail => {
            const header = showRecipients ? mail.to ?? '' : mail.from
            const name = correspondent(header).name || (showRecipients ? 'No recipient' : 'Unknown sender')
            const subject = mail.subject || '(No subject)'
            return (
              <li key={mail.id} className="message-item">
                <button
                  type="button"
                  id={compact ? `room-message-${mail.id}` : undefined}
                  className={mail.unread ? 'message-row unread' : 'message-row'}
                  disabled={updating}
                  aria-current={mail.id === activeId ? 'true' : undefined}
                  onClick={() => void onOpenMessage(mail.id)}
                >
                  {compact && <SenderStamp header={header} />}
                  <span className="message-from" title={header}>
                    {mail.unread && <span className="sr-only">Unread </span>}
                    {showRecipients && mail.to && 'To '}{name}
                  </span>
                  <span className="message-subject">{subject}</span>
                  <span className="message-snippet">
                    <ReplyStatus id={mail.id} />{snippetText(mail.snippet)}
                  </span>
                  <span className="message-date" title={mail.date}>{displayDate(mail.date)}</span>
                </button>
                {onStar && (
                  <MailTool icon="star" className="star-tool" aria-pressed={mail.starred}
                    label={`${mail.starred ? 'Unstar' : 'Star'} · ${subject}`}
                    onClick={() => onStar(mail)} busy={loading || updating} />
                )}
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
