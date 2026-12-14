import './letter.css'
import { useState } from 'react'
import type { ReactNode } from 'react'
import EmailBody from './EmailBody'
import LabelPicker from './LabelPicker'
import { MailIcon, MailTool } from './MailIcon'
import { correspondent, displayDate, fileSize, gmailUrl } from './mailPresentation'
import { Postmark } from './Postage'
import ReplyBox from './ReplyBox'
import SenderStamp from './SenderStamp'
import type { MailFolder, MailLabel, MailMessage } from './types'
import type { MoveAction } from './useMessageReader'

type MessageDetailProps = {
  message: MailMessage
  labels: MailLabel[] | null
  labelsError: string
  error?: string
  updating: boolean
  onClose: () => void
  onRetryLabels: () => void
  onMove: (action: MoveAction) => void
  onLabelChange: (id: string, applied: boolean) => void
  folderName?: string
  folder?: MailFolder
  panelActions?: ReactNode
  pager?: ReactNode
}

export default function MessageDetail({
  message, labels, labelsError, error, updating, onClose, onRetryLabels, onMove, onLabelChange,
  folderName = 'Inbox', folder = 'inbox', panelActions, pager,
}: MessageDetailProps) {
  const [plain, setPlain] = useState(false)
  const [details, setDetails] = useState(false)
  const applied = labels?.filter(label => message.labelIds.includes(label.id)) ?? []
  const unread = message.labelIds.includes('UNREAD')
  const starred = message.labelIds.includes('STARRED')
  const trash = folder === 'trash' || message.labelIds.includes('TRASH')
  const canFile = !trash && folder !== 'sent' && !message.labelIds.includes('DRAFT')
  const inInbox = folder === 'inbox' || message.labelIds.includes('INBOX')
  const date = displayDate(message.date, true)
  const gmail = gmailUrl(message.threadId || message.id)
  const sender = correspondent(message.from)
  const files = message.attachments ?? []
  return (
    <article className="message-detail" aria-label="Open message">
      <header className="letter-toolbar">
        <MailTool icon="back" label={`Back to ${folderName}`} busy={updating} onClick={onClose} />
        <span className="tool-divider" />
        <MailTool icon="star" className="star-tool" label={starred ? 'Unstar' : 'Star'} aria-pressed={starred}
          busy={updating} onClick={() => onLabelChange('STARRED', !starred)} />
        {canFile && inInbox &&
          <MailTool icon="archive" label="Archive" busy={updating} onClick={() => onMove('archive')} />}
        {canFile && !inInbox && !message.labelIds.includes('SENT') &&
          <MailTool icon="inbox" label="Move to Inbox" busy={updating} onClick={() => onMove('inbox')} />}
        <MailTool icon={unread ? 'read' : 'unread'} label={unread ? 'Mark as read' : 'Mark as unread'}
          busy={updating} onClick={() => onLabelChange('UNREAD', !unread)} />
        <LabelPicker labels={labels} applied={message.labelIds} error={labelsError} updating={updating}
          onRetry={onRetryLabels} onChange={onLabelChange} />
        {trash
          ? <MailTool icon="restore" label="Restore from Trash" busy={updating} onClick={() => onMove('restore')} />
          : <MailTool icon="trash" className="trash-tool" label="Move to Trash" busy={updating} onClick={() => onMove('trash')} />}
        <span className="mail-spacer" />
        {panelActions}
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="letter-scroll" tabIndex={0} role="region" aria-label="Message contents">
        <div className="letter-page">
          <div className="letter-subject">
            <h2 dir="auto">{message.subject || '(No subject)'}</h2>
            <Postmark />
          </div>
          <div className="letter-address">
            <SenderStamp header={message.from} />
            <div className="sender-details">
              <strong title={message.from}>
                <bdi>{sender.name || 'Unknown sender'}</bdi>
                {sender.address && sender.address !== sender.name && <bdi className="sender-email">{sender.address}</bdi>}
              </strong>
              <button className="address-toggle" type="button" aria-expanded={details} onClick={() => setDetails(!details)}>
                <span>{message.to ? `To ${correspondent(message.to).name}` : 'Message details'}</span>
                <MailIcon name="down" />
              </button>
            </div>
            <span className="letter-date" title={message.date}>{date}</span>
          </div>
          {details && (
            <dl className="address-sheet">
              {[['From', message.from], ['To', message.to], ['Cc', message.cc], ['Date', message.date], ['Reply to', message.replyTo]]
                .filter(([, value]) => value)
                .map(([tag, value]) => <div key={tag}><dt>{tag}</dt><dd dir="auto">{value}</dd></div>)}
            </dl>
          )}
          {applied.length > 0 && (
            <ul className="applied-labels" aria-label="Applied labels">
              {applied.map(label => <li key={label.id}><MailIcon name="label" />{label.name}</li>)}
            </ul>
          )}
          {files.length > 0 && (
            <details className="letter-attachments">
              <summary>
                <MailIcon name="clip" />
                {files.length === 1 ? '1 attachment' : `${files.length} attachments`}
                <MailIcon name="down" />
              </summary>
              <ul>
                {files.map((file, index) => (
                  <li key={index}><bdi>{file.name}</bdi><span>{fileSize(file.size)}</span></li>
                ))}
              </ul>
              <a href={gmail} target="_blank" rel="noopener noreferrer">
                View files in Gmail <MailIcon name="external" />
              </a>
            </details>
          )}
          <div className="letter-body">
            <EmailBody message={message} plain={plain} />
          </div>
        </div>
      </div>
      <footer className="letter-footer">
        {message.replyTo && !trash
          ? <ReplyBox id={message.id} to={message.replyTo} />
          : <a className="mail-gmail" href={gmail} target="_blank" rel="noopener noreferrer">Open in Gmail <MailIcon name="external" /></a>}
        <div className="letter-navigation">
          {message.html && (
            <MailTool icon="text" label={plain ? 'Show original HTML' : 'Show plain text'} aria-pressed={plain}
              onClick={() => setPlain(!plain)} />
          )}
          {message.replyTo && !trash && <a className="mail-tool" href={gmail} target="_blank"
            rel="noopener noreferrer" aria-label="Open in Gmail" title="Open in Gmail"><MailIcon name="external" /></a>}
          {pager}
        </div>
      </footer>
    </article>
  )
}
