import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { changeLabel, restoreMessage, trashMessage } from '../mail/api'
import Inbox from '../mail/Inbox'
import { MailTool } from '../mail/MailIcon'
import MessageDetail from '../mail/MessageDetail'
import { gmailUrl } from '../mail/mailPresentation'
import type { MailFolder, MailSummary } from '../mail/types'
import { useInbox } from '../mail/useInbox'
import { useMessageReader } from '../mail/useMessageReader'
import type { MoveAction } from '../mail/useMessageReader'
import { stationForFolder } from './roomLayout'
import type { Station } from './roomLayout'
import FolderTools from './FolderTools'
import MailHeading from './MailHeading'

type RoomFolderProps = {
  folder: MailFolder
  title: string
  labelId?: string
  onTask: (station: Station) => void
  panelActions: ReactNode
  onFolders?: () => void
}

const moveNotices = {
  archive: 'Message archived.',
  inbox: 'Moved to Inbox.',
  trash: 'Moved to Trash.',
  restore: 'Restored from Trash.',
}

export default function RoomFolder({ folder, title, labelId, onTask, panelActions, onFolders }: RoomFolderProps) {
  const [filter, setFilter] = useState({ unread: false, search: '' })
  const { unread, search } = filter
  const page = useInbox(folder, unread, labelId, search)
  const [move, setMove] = useState<{ id: string, action: MoveAction }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const folderPane = useRef<HTMLDivElement>(null)
  const readerPane = useRef<HTMLDivElement>(null)
  const listPane = useRef<HTMLDivElement>(null)
  const [lastOpened, setLastOpened] = useState('')
  const changed = useRef(false)

  const reader = useMessageReader({
    onRemove: (id, action) => {
      onTask(action === 'trash' ? 'trash' : action === 'archive' ? 'organizer' : 'inbox')
      setMove({ id, action })
      // Archiving an email keeps its star and its custom labels.
      if ((folder === 'starred' || labelId) && (action === 'archive' || action === 'inbox')) {
        page.reloadPage()
      } else {
        page.removeMessage(id)
      }
    },
    onLabels: (id, ids) => {
      onTask('organizer')
      page.syncLabels(id, ids)
      // Let people finish reading before a filter removes the current row.
      if (unread || labelId || search || folder === 'starred') changed.current = true
    },
    onClose: () => {
      if (changed.current) page.reloadPage()
      changed.current = false
    },
  })
  const selected = reader.selected
  const reading = Boolean(reader.openingId || selected || reader.error)
  const messages = page.page.messages
  const index = messages.findIndex(message => message.id === selected?.id)
  const locked = reader.updating || busy

  const nested = Boolean(onFolders)
  useEffect(() => {
    if (nested) folderPane.current?.focus({ preventScroll: true })
  }, [nested])

  useLayoutEffect(() => {
    if (reading) {
      readerPane.current?.focus({ preventScroll: true })
    } else if (lastOpened) {
      const row = listPane.current?.querySelector<HTMLButtonElement>(`#room-message-${CSS.escape(lastOpened)}`)
      const target = row ?? listPane.current
      target?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'nearest' })
    }
  }, [reading, selected?.id, lastOpened])

  useEffect(() => {
    listPane.current?.scrollTo(0, 0)
  }, [page.pageToken, filter])

  function open(id: string) {
    onTask(stationForFolder(folder))
    setLastOpened(id)
    setMove(undefined)
    setError('')
    return reader.openMessage(id)
  }

  async function toggleStar(message: MailSummary) {
    setBusy(true)
    setError('')
    try {
      const { labelIds } = await changeLabel(message.id, 'STARRED', !message.starred)
      page.syncLabels(message.id, labelIds)
      if (folder === 'starred' && !labelIds.includes('STARRED')) page.removeMessage(message.id)
      else if (search) page.reloadPage()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not change star.')
    } finally {
      setBusy(false)
    }
  }

  async function undoMove() {
    if (!move || busy) return
    setBusy(true)
    setError('')
    try {
      const { id, action } = move
      if (action === 'trash') await restoreMessage(id)
      else if (action === 'restore') await trashMessage(id)
      else await changeLabel(id, 'INBOX', action === 'archive')
      onTask(stationForFolder(folder))
      setMove(undefined)
      page.reloadPage()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not undo the move.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="room-folder" ref={folderPane} tabIndex={-1} onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return
      if (reading) {
        event.preventDefault()
        if (!locked) reader.closeMessage()
      } else if (onFolders) {
        event.preventDefault()
        onFolders()
      }
    }}>
      <div className="folder-list" hidden={reading}>
        <MailHeading title={title} back={onFolders}>
          <MailTool icon="refresh" label="Refresh" busy={page.loading || locked} onClick={() => {
            listPane.current?.scrollTo(0, 0)
            onTask(stationForFolder(folder))
            page.refreshInbox()
          }} />
          {panelActions}
        </MailHeading>
        <FolderTools title={title} {...filter} disabled={locked} filter={(nextUnread, query) => {
          if (unread === nextUnread && search === query) return
          onTask(stationForFolder(folder))
          setFilter({ unread: nextUnread, search: query })
          setError('')
          setMove(undefined)
        }} />
        {error && <p role="alert" className="error">{error}</p>}
        <div className="room-panel-scroll" ref={listPane} tabIndex={-1}>
          <Inbox
            {...page}
            title={title}
            compact
            unreadOnly={unread}
            showRecipients={folder === 'sent'}
            emptyMessage={search ? 'No matching messages.' : unread ? undefined :
              folder === 'label' ? 'No mail with this label.' : folder === 'trash' ? 'Trash is empty.' : undefined}
            updating={locked}
            onOpenMessage={open}
            onStar={toggleStar}
          />
          {page.error && (
            <div className="mail-recovery">
              {page.status === 401 ? <a href="/auth/google/login">Sign in with Google</a>
                : page.status === 403 || page.status === 409
                  ? <a href="/auth/google/login?reconnect=true">Reconnect Gmail</a>
                  : <button type="button" onClick={page.reloadPage}>Retry</button>}
            </div>
          )}
        </div>
        {move && (
          <div className="move-notice" role="status">
            {moveNotices[move.action]}
            <button type="button" disabled={busy} onClick={undoMove}>Undo</button>
            <MailTool icon="close" label="Dismiss" onClick={() => setMove(undefined)} />
          </div>
        )}
      </div>
      {reading && (
        <div className="room-reader" tabIndex={-1} ref={readerPane}>
          {selected ? (
            <MessageDetail
              key={selected.id}
              message={selected}
              labels={reader.labels}
              labelsError={reader.labelsError}
              onRetryLabels={reader.retryLabels}
              error={reader.error}
              updating={reader.updating}
              onClose={reader.closeMessage}
              onMove={action => void reader.updateMessage(action)}
              onLabelChange={(id, applied) => void reader.updateMessage({ id, applied })}
              folderName={title}
              folder={folder}
              panelActions={panelActions}
              pager={index >= 0 && messages.length > 1 && (
                <div className="letter-pager">
                  <MailTool icon="previous" label="Previous message" disabled={index === 0} busy={locked}
                    onClick={() => void open(messages[index - 1].id)} />
                  <span>{index + 1} / {messages.length}</span>
                  <MailTool icon="next" label="Next message" disabled={index === messages.length - 1} busy={locked}
                    onClick={() => void open(messages[index + 1].id)} />
                </div>
              )}
            />
          ) : (
            <>
              <header className="letter-toolbar">
                <MailTool icon="back" label={`Back to ${title}`} onClick={reader.closeMessage} />
                <span className="mail-spacer" />
                {panelActions}
              </header>
              {reader.error && (
                <>
                  <p className="error" role="alert">{reader.error}</p>
                  <div className="mail-recovery">
                    <button type="button" onClick={() => void open(lastOpened)}>Retry</button>
                    <a target="_blank" rel="noopener noreferrer"
                      href={gmailUrl(messages.find(item => item.id === lastOpened)?.threadId || lastOpened)}>
                      Open in Gmail
                    </a>
                  </div>
                </>
              )}
              {reader.openingId && <p className="inbox-status" role="status">Opening message…</p>}
            </>
          )}
        </div>
      )}
    </div>
  )
}
