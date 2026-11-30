import { useEffect, useRef, useState } from 'react'
import Inbox from '../mail/Inbox'
import MessageDetail from '../mail/MessageDetail'
import type { MailFolder } from '../mail/types'
import { useInbox } from '../mail/useInbox'
import { useMessageReader } from '../mail/useMessageReader'

type RoomFolderProps = {
  folder: MailFolder
  title: string
  labelId?: string
}

export default function RoomFolder({ folder, title, labelId }: RoomFolderProps) {
  const [unread, setUnread] = useState(false)
  const page = useInbox(folder, unread, labelId)
  const readerPane = useRef<HTMLDivElement>(null)
  const listPane = useRef<HTMLDivElement>(null)
  const lastOpenedId = useRef<string | null>(null)
  const reader = useMessageReader({
    onRemove: page.removeMessage,
    onClose: () => {
      requestAnimationFrame(() => {
        const row = lastOpenedId.current
          ? document.getElementById(`room-message-${lastOpenedId.current}`)
          : null
        const focusTarget = row ?? listPane.current
        focusTarget?.focus({ preventScroll: true })
      })
    },
  })
  const messageId = reader.selected?.id
  const reading = Boolean(reader.openingId || messageId || reader.error)

  useEffect(() => {
    if (messageId) readerPane.current?.focus({ preventScroll: true })
  }, [messageId])

  function filterUnread(next: boolean) {
    if (unread === next) return
    setUnread(next)
    page.refreshInbox()
    listPane.current?.scrollTo(0, 0)
  }

  return (
    <>
      {!reading && (
        <div className="room-filter-bar">
          {folder === 'inbox' && (
            <div className="room-filters" aria-label="Inbox filter" role="group">
              <button type="button" aria-pressed={!unread} onClick={() => filterUnread(false)}>All</button>
              <button type="button" aria-pressed={unread} onClick={() => filterUnread(true)}>Unread</button>
            </div>
          )}
          <button type="button" className="room-refresh" onClick={page.refreshInbox} disabled={page.loading}>
            Refresh
          </button>
        </div>
      )}
      <div className="room-panel-scroll" ref={listPane} hidden={reading} tabIndex={-1}>
        <Inbox
          {...page}
          title={title}
          compact
          unreadOnly={unread}
          showRecipients={folder === 'sent'}
          emptyMessage={folder === 'label' ? 'No mail with this label.' : folder === 'trash' ? 'Trash is empty.' : undefined}
          updating={reader.updating}
          onOpenMessage={(id) => {
            lastOpenedId.current = id
            return reader.openMessage(id)
          }}
        />
        {page.error && <a className="room-reconnect" href="/auth/google/login?reconnect=true">Reconnect Gmail</a>}
      </div>
      {reading && (
        <div className="room-panel-scroll room-reader" tabIndex={-1} ref={readerPane}>
          {reader.error && <p className="error" role="alert">{reader.error}</p>}
          {reader.openingId && <p className="reading-status" role="status">Opening message…</p>}
          {reader.selected ? (
            <MessageDetail
              key={reader.selected.id}
              message={reader.selected}
              labels={reader.labels}
              labelsError={reader.labelsError}
              updating={reader.updating}
              onClose={reader.closeMessage}
              onTrash={folder !== 'trash' ? () => void reader.updateMessage('trash') : undefined}
              onArchive={folder === 'inbox' ? () => void reader.updateMessage('archive') : undefined}
              onLabelChange={(id, applied) => void reader.updateMessage({ id, applied })}
              folderName={title}
            />
          ) : (
            <button type="button" className="secondary" onClick={reader.closeMessage}>
              Back to {title.toLowerCase()}
            </button>
          )}
        </div>
      )}
    </>
  )
}
