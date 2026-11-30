import { useEffect, useRef, useState } from 'react'
import type { useSession } from '../auth/useSession'
import ComposeForm from '../mail/ComposeForm'
import type { ComposeFormHandle } from '../mail/ComposeForm'
import RoomAssistant from './RoomAssistant'
import RoomFolder from './RoomFolder'
import RoomOrganizer from './RoomOrganizer'
import RoomScene from './RoomScene'
import { stations } from './roomLayout'
import type { Station } from './roomLayout'
import '../mail/mail.css'
import './room.css'

type Session = ReturnType<typeof useSession>

export default function IsometricMailroom({ session }: { session: Session }) {
  const [active, setActive] = useState<Station | null>(() => session.error ? 'inbox' : null)
  const [assistantStarted, setAssistantStarted] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const composeForm = useRef<ComposeFormHandle>(null)
  const buttons = useRef<Partial<Record<Station, HTMLButtonElement>>>({})
  const userId = session.user?.id
  const assistantOpen = active === 'assistant'
  const mailPanelOpen = active !== null && !assistantOpen
  const directFolder = active === 'inbox' || active === 'sent' || active === 'trash' ? active : null
  const title = active && userId
    ? active === 'compose' ? 'New message' : stations[active].label
    : 'Connect Gmail'

  useEffect(() => {
    if (active && active !== 'assistant' && (active !== 'compose' || !userId)) {
      titleRef.current?.focus({ preventScroll: true })
    }
  }, [active, userId])

  function closePanel() {
    const previous = active
    setActive(null)
    if (previous) buttons.current[previous]?.focus({ preventScroll: true })
  }

  function toggleStation(station: Station) {
    if (active === station) {
      closePanel()
      return
    }
    if (station === 'assistant') setAssistantStarted(true)
    setActive(station)
  }

  const signIn = !userId && (
    <div className="room-panel-scroll room-auth">
      {session.error && <p className="error" role="alert">{session.error}</p>}
      {session.notice && <p role="status">{session.notice}</p>}
      {session.loading ? (
        <p role="status">Checking your account…</p>
      ) : (
        <a className="google-button" href="/auth/google/login">Sign in with Google</a>
      )}
    </div>
  )

  return (
    <main
      className="isometric-mailroom"
      data-panel-open={mailPanelOpen}
      data-assistant-open={assistantOpen}
      aria-label="Mini Mailroom"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && active && !event.defaultPrevented && !event.nativeEvent.isComposing) {
          event.preventDefault()
          closePanel()
        }
      }}
    >
      <RoomScene
        active={active}
        onToggle={toggleStation}
        registerButton={(station, button) => {
          if (button) buttons.current[station] = button
          else delete buttons.current[station]
        }}
      />
      <section
        id="room-mail-panel"
        className="room-panel"
        aria-labelledby="room-panel-title"
        hidden={!mailPanelOpen}
      >
        <header className="room-panel-heading">
          <h1 id="room-panel-title" tabIndex={-1} ref={titleRef}>{title}</h1>
          <button type="button" className="room-close" aria-label="Close panel" onClick={closePanel}>×</button>
        </header>
        {mailPanelOpen && signIn}
        {userId && (
          <>
            {directFolder && (
              <RoomFolder key={`${userId}:${directFolder}`} folder={directFolder} title={stations[directFolder].label} />
            )}
            {active === 'organizer' && <RoomOrganizer key={userId} />}
            <div className="room-panel-scroll room-composer" hidden={active !== 'compose'}>
              <ComposeForm key={userId} ref={composeForm} open={active === 'compose'} />
            </div>
            {active === 'inbox' && (
              <details className="room-account">
                <summary>Account</summary>
                <div className="room-account-content">
                  <span>{session.user?.email}</span>
                  <a href="/auth/google/login?reconnect=true">Reconnect Gmail</a>
                  <button
                    type="button"
                    className="secondary"
                    disabled={session.signingOut}
                    onClick={() => void session.signOut()}
                  >
                    {session.signingOut ? 'Signing out…' : 'Sign out'}
                  </button>
                  <p>Signing out disconnects Gmail and ends your other Mini Mailroom sessions.</p>
                  {session.error && <p className="error" role="alert">{session.error}</p>}
                </div>
              </details>
            )}
          </>
        )}
      </section>
      <RoomAssistant
        open={assistantOpen}
        started={assistantStarted}
        userId={userId}
        signIn={assistantOpen && signIn}
        onClose={closePanel}
        onUseDraft={(draft) => {
          if (!composeForm.current?.loadDraft(draft)) return false
          setActive('compose')
          return true
        }}
      />
    </main>
  )
}
