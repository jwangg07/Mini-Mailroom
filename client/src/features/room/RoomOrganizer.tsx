import { useEffect, useRef, useState } from 'react'
import { MailIcon } from '../mail/MailIcon'
import { getLabels } from '../mail/api'
import type { MailFolder, MailLabel } from '../mail/types'
import MailNavigation from './MailNavigation'
import type { MailNavigationProps } from './MailNavigation'
import RoomFolder from './RoomFolder'
import { stationForFolder, stations } from './roomLayout'
import type { Station } from './roomLayout'

const folders = [
  { folder: 'inbox', title: 'Inbox' },
  { folder: 'starred', title: 'Starred' },
  { folder: 'sent', title: 'Sent' },
  { folder: 'archive', title: 'Archive' },
  { folder: 'trash', title: 'Trash' },
] as const

type Destination =
  | { folder: Exclude<MailFolder, 'label'>; title: string; labelId?: undefined }
  | { folder: 'label'; title: string; labelId: string }

export default function RoomOrganizer({ navigation, onTask }: { navigation: MailNavigationProps; onTask: (station: Station) => void }) {
  const [destination, setDestination] = useState<Destination | null>(null)
  const [labels, setLabels] = useState<MailLabel[] | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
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
    if (!destination) opener.current?.focus({ preventScroll: true })
  }, [destination])

  function open(next: Destination, from: HTMLButtonElement) {
    const station = stationForFolder(next.folder)
    if (station !== 'organizer') {
      navigation.onNavigate(station)
      return
    }
    opener.current = from
    onTask(station)
    setDestination(next)
  }

  return (
    <>
      {!destination && <MailNavigation {...navigation} />}
      <div className="room-panel-scroll room-organizer" hidden={destination !== null}>
        <div className="organizer-heading">
          <h2>All folders</h2>
          <button type="button" aria-haspopup="dialog" onClick={() => navigation.onNavigate('assistant')}>
            Ask {stations.assistant.label}
          </button>
        </div>
        <ul className="room-organizer-list folder-index">
          {folders.map((folder) => (
            <li key={folder.folder}>
              <button type="button" onClick={(event) => open(folder, event.currentTarget)}>
                <MailIcon name={folder.folder === 'starred' ? 'star' : folder.folder} />
                {folder.title}<MailIcon name="next" />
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
                    <MailIcon name="label" />{label.name}<MailIcon name="next" />
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
      {destination && (
        <RoomFolder {...destination} onTask={onTask} navigation={navigation} onFolders={() => {
          setDestination(null)
          onTask('organizer')
        }} />
      )}
    </>
  )
}
