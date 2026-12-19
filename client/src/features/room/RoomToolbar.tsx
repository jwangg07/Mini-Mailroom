import { useEffect, useRef, useState } from 'react'
import type { useSession } from '../auth/useSession'
import './roomToolbar.css'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function RoomClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timeout: number
    const minute = 60_000

    function schedule() {
      timeout = window.setTimeout(() => {
        setNow(new Date())
        schedule()
      }, minute - Date.now() % minute)
    }

    schedule()
    return () => window.clearTimeout(timeout)
  }, [])

  return <time className="room-clock" dateTime={now.toISOString()} title="Local time">{timeFormat.format(now)}</time>
}

type RoomToolbarProps = {
  session: ReturnType<typeof useSession>
  canZoomIn: boolean
  canZoomOut: boolean
  onZoom: (direction: -1 | 1) => void
  showLabels: boolean
  onToggleLabels: () => void
  onSettings: () => void
}

export default function RoomToolbar({
  session, canZoomIn, canZoomOut, onZoom, showLabels, onToggleLabels, onSettings,
}: RoomToolbarProps) {
  const { user, loading, signingOut, error, notice, signOut } = session
  const signInLink = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (!user && notice) signInLink.current?.focus({ preventScroll: true })
  }, [user, notice])

  return (
    <header className="room-toolbar">
      <div className="room-account-corner">
        {user ? (
          <>
            <button
              className="room-retro-button room-account-button"
              type="button"
              popoverTarget="room-account-actions"
              title={user.email}
            >
              <span className="room-session-email">{user.email}</span>
              <span aria-hidden="true" className="room-account-arrow">▾</span>
            </button>
            <div className="room-account-actions" id="room-account-actions" popover="auto">
              {user.name && user.name !== user.email && <strong>{user.name}</strong>}
              <span>{user.email}</span>
              {!user.contactPhotos && (
                <>
                  <a href="/auth/google/login?reconnect=true&contact_photos=true">Use Google contact photos</a>
                  <p>Uses read-only Google Contacts access. Reconnecting clears drafts.</p>
                </>
              )}
              <p>Signing out disconnects Gmail and ends your other Mini Mailroom sessions.</p>
              <button
                type="button"
                className="room-retro-button"
                onClick={() => void signOut()}
                disabled={signingOut}
              >
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
              <a href="/auth/google/login?reconnect=true">Reconnect Gmail</a>
              {error && <p className="error" role="alert">{error}</p>}
            </div>
          </>
        ) : loading ? (
          <span className="room-session-loading" role="status">Checking session…</span>
        ) : (
          <a className="room-retro-button" href="/auth/google/login" ref={signInLink}>Sign in with Google</a>
        )}
        {(error || notice) && (
          <p className="room-session-feedback" role={error ? 'alert' : 'status'}>{error ?? notice}</p>
        )}
      </div>
      <RoomClock />
      <div className="room-corner-controls" role="group" aria-label="Room controls">
        <button
          type="button"
          className="room-retro-button"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={!canZoomOut}
          onClick={() => onZoom(-1)}
        >
          <span className="room-control-icon room-minus" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="room-retro-button"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={!canZoomIn}
          onClick={() => onZoom(1)}
        >
          <span className="room-control-icon room-plus" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="room-retro-button"
          aria-label="Furniture labels"
          aria-pressed={showLabels}
          title={showLabels ? 'Hide furniture labels' : 'Show furniture labels'}
          onClick={onToggleLabels}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M1 4h20v13H1zM3 6v9h16V6zM5 8h12v2H5zM5 11h8v2H5z" />
            {!showLabels && <path d="M1 19h3v-3h3v-3h3v-3h3V7h3V4h3V1h2v4h-2v3h-3v3h-3v3h-3v3H7v3H4v1H1z" />}
          </svg>
        </button>
        <button
          type="button"
          className="room-retro-button"
          aria-label="Settings"
          aria-haspopup="dialog"
          aria-controls="room-settings"
          title="Settings"
          onClick={onSettings}
        >
          <span className="room-control-icon room-gear" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
