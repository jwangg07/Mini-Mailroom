import type { InboxPage } from './types'

type InboxProps = {
  page: InboxPage
  pageToken: string
  loading: boolean
  updating: boolean
  activeId?: string
  error: string
  refreshInbox: () => void
  showOlderMessages: () => void
  onOpenMessage: (id: string) => Promise<void>
  title?: string
  compact?: boolean
  unreadOnly?: boolean
  showRecipients?: boolean
  emptyMessage?: string
}

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const shortTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function displayDate(value: string, compact: boolean) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  if (compact && date.toDateString() === new Date().toDateString()) return shortTime.format(date)
  return shortDate.format(date)
}

export default function Inbox({
  page,
  pageToken,
  loading,
  updating,
  activeId,
  error,
  refreshInbox,
  showOlderMessages,
  onOpenMessage,
  title = 'Inbox',
  compact = false,
  unreadOnly = false,
  showRecipients = false,
  emptyMessage,
}: InboxProps) {
  return (
    <>
      {!compact && <div className="mail-toolbar inbox-toolbar">
        <h2>{title}</h2>
        <button
          className="secondary"
          disabled={loading || updating}
          onClick={refreshInbox}
        >
          Refresh
        </button>
      </div>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {loading && (
        <p className="inbox-status" role="status">Loading messages…</p>
      )}
      {!loading && !error && page.messages.length === 0 && (
        <p className="inbox-status">
          {unreadOnly ? 'No unread messages.' : emptyMessage ?? (title === 'Inbox' ? 'Your inbox is empty.' : `No ${title.toLowerCase()} messages.`)}
        </p>
      )}
      {page.messages.length > 0 && (
        <ul className="message-list">
          {page.messages.map((mail) => (
              <li key={mail.id}>
                <button
                  id={compact ? `room-message-${mail.id}` : undefined}
                  className={mail.unread ? 'message-row unread' : 'message-row'}
                  disabled={updating}
                  aria-current={mail.id === activeId ? 'true' : undefined}
                  onClick={() => void onOpenMessage(mail.id)}
                >
                  <span className="message-from">
                    {mail.unread && <span className="sr-only">Unread: </span>}
                    {showRecipients ? (mail.to ? `To: ${mail.to}` : 'No recipient') : mail.from}
                  </span>
                  <span className="message-subject">
                    {mail.subject || '(No subject)'}
                  </span>
                  <span className="message-snippet">{mail.snippet}</span>
                  <span className="message-date" title={mail.date}>
                    {displayDate(mail.date, compact)}
                  </span>
                </button>
              </li>
          ))}
        </ul>
      )}
      {(page.nextPageToken || pageToken) && (
        <div className="mail-toolbar inbox-pagination">
          {page.nextPageToken && (
            <button
              className="secondary"
              disabled={loading || updating}
              onClick={showOlderMessages}
            >
              Older messages
            </button>
          )}
          {pageToken && (
            <button
              className="secondary"
              disabled={loading || updating}
              onClick={refreshInbox}
            >
              Newest messages
            </button>
          )}
        </div>
      )}
    </>
  )
}
