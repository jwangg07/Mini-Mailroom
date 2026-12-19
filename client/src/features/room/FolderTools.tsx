import { useRef, useState } from 'react'
import { DensityTool, MailIcon, MailTool } from '../mail/MailIcon'

type FolderToolsProps = {
  title: string
  unread: boolean
  search: string
  filter: (unread: boolean, query: string) => void
  disabled: boolean
  collapsed: boolean
  toggleDensity: () => void
  loading: boolean
  onRefresh: () => void
}

export default function FolderTools({
  title, unread, search, filter, disabled, collapsed, toggleDensity, loading, onRefresh,
}: FolderToolsProps) {
  const [text, setText] = useState(search)

  const input = useRef<HTMLInputElement>(null)

  function apply(nextUnread: boolean) {
    setText(text.trim())
    filter(nextUnread, text.trim())
  }

  function clear() {
    setText('')
    if (search) filter(unread, '')
    input.current?.focus()
  }

  return (
    <div className="folder-tools">
      <form role="search" className="mail-search" onSubmit={event => {
        event.preventDefault()
        apply(unread)
      }} onKeyDown={event => {
        if (event.key === 'Escape' && (text || search) && !event.nativeEvent.isComposing) {
          event.preventDefault()
          clear()
        }
      }}>
        <button type="submit" disabled={disabled} aria-label="Search" title="Search">
          <MailIcon name="search" />
        </button>
        <input type="search" ref={input} enterKeyHint="search" value={text} maxLength={512} disabled={disabled} aria-label={`Search ${title}`}
          autoComplete="off" placeholder="Search" title={`Search ${title}`} onChange={event => {
            setText(event.target.value)
            if (!event.target.value && search) filter(unread, '')
          }} />
        {(text || search) && <MailTool icon="close" label="Clear search" onClick={clear} disabled={disabled} />}
      </form>
      <div className="room-filters" aria-label="Mail filter" role="group">
        <button type="button" disabled={disabled} aria-pressed={!unread} onClick={() => apply(false)}>All</button>
        <button type="button" disabled={disabled} aria-pressed={unread} onClick={() => apply(true)}>Unread</button>
      </div>
      <DensityTool collapsed={collapsed} toggleDensity={toggleDensity} />
      <MailTool icon="refresh" label="Refresh" busy={loading || disabled} onClick={onRefresh} />
    </div>
  )
}
