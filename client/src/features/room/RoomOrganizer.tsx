import { useEffect, useRef, useState } from 'react'
import { getLabels } from '../mail/api'
import type { MailFolder, MailLabel } from '../mail/types'
import RoomFolder from './RoomFolder'

const folders = [
  { folder: 'inbox', title: 'Inbox' },
  { folder: 'sent', title: 'Sent' },
  { folder: 'archive', title: 'Archive' },
  { folder: 'trash', title: 'Trash' },
] as const

type Destination =
  | { folder: Exclude<MailFolder, 'label'>; title: string; labelId?: undefined }
  | { folder: 'label'; title: string; labelId: string }

export default function RoomOrganizer() {
  const [destination, setDestination] = useState<Destination | null>(null)
  const [labels, setLabels] = useState<MailLabel[] | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const folderHeading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const request = new AbortController()
    void getLabels(request.signal).then(
      (result) => {
        if (!request.signal.aborted) setLabels(result)
      },
      (reason) => {
        if (request.signal.aborted) return
        setError(reason instanceof Error ? reason.message : 'Could not load labels.')
      },
    )
    return () => request.abort()
  }, [reload])

  useEffect(() => {
    if (destination) folderHeading.current?.focus({ preventScroll: true })
    else if (opener.current) opener.current.focus({ preventScroll: true })
  }, [destination])

  function open(next: Destination, from: HTMLButtonElement) {
    opener.current = from
    setDestination(next)
  }

  return (
    <>
      <div className="room-panel-scroll room-organizer" hidden={destination !== null}>
        <h2>Folders</h2>
        <ul className="room-organizer-list">
          {folders.map((folder) => (
            <li key={folder.folder}>
              <button type="button" onClick={(event) => open(folder, event.currentTarget)}>
                {folder.title}<span aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
        <h2>Gmail labels</h2>
        {error ? (
          <div className="room-organizer-error">
            <p className="error" role="alert">{error}</p>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                setError('')
                setReload((previous) => previous + 1)
              }}
            >
              Retry labels
            </button>
          </div>
        ) : labels === null ? <p role="status">Loading labels…</p>
          : labels.length === 0 ? <p>No Gmail labels yet.</p>
          : (
            <ul className="room-organizer-list">
              {labels.map((label) => (
                <li key={label.id}>
                  <button
                    type="button"
                    onClick={(event) => open(
                      { folder: 'label', title: label.name, labelId: label.id },
                      event.currentTarget,
                    )}
                  >
                    {label.name}<span aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
      {destination && (
        <>
          <div className="room-organizer-crumb">
            <button
              className="secondary"
              type="button"
              onClick={() => setDestination(null)}
            >
              ‹ All folders
            </button>
            <h2 tabIndex={-1} ref={folderHeading}>{destination.title}</h2>
          </div>
          <RoomFolder {...destination} />
        </>
      )}
    </>
  )
}
