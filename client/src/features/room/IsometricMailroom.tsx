import { useEffect, useRef, useState } from 'react'
import type { useSession } from '../auth/useSession'
import ComposeForm from '../mail/ComposeForm'
import type { ComposeFormHandle } from '../mail/ComposeForm'
import RoomAssistant from './RoomAssistant'
import RoomDialog from './RoomDialog'
import RoomFolder from './RoomFolder'
import RoomOrganizer from './RoomOrganizer'
import RoomScene from './RoomScene'
import RoomToolbar from './RoomToolbar'
import { stations } from './roomLayout'
import type { Station } from './roomLayout'
import '../mail/mail.css'
import './room.css'

type Session = ReturnType<typeof useSession>
type MailStation = Exclude<Station, 'assistant'>
const zoomLevels = [0.8, 1, 1.2, 1.4]

export default function IsometricMailroom({ session }: { session: Session }) {
  const [active, setActive] = useState<MailStation | null>(null)
  const [assistantStarted, setAssistantStarted] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [zoomStep, setZoomStep] = useState(1)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const composeForm = useRef<ComposeFormHandle>(null)
  const buttons = useRef<Partial<Record<Station, HTMLButtonElement>>>({})
  const userId = session.user?.id
  const mailPanelOpen = active !== null
  const directFolder = active === 'inbox' || active === 'sent' || active === 'trash' ? active : null
  const title = active && userId
    ? active === 'compose' ? 'New message' : stations[active].label
    : 'Connect Gmail'

  useEffect(() => {
    if (active && (active !== 'compose' || !userId)) {
      titleRef.current?.focus({ preventScroll: true })
    }
  }, [active, userId])

  function closePanel() {
    const previous = active
    setActive(null)
    if (previous) buttons.current[previous]?.focus({ preventScroll: true })
  }

  function toggleStation(station: Station) {
    if (station === 'assistant') {
      setAssistantStarted(true)
      setAssistantOpen(true)
      return
    }
    if (active === station) {
      closePanel()
      return
    }
    setActive(station)
  }

  const signIn = !userId && (
    <div className="room-panel-scroll room-auth">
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
      aria-label="Mini Mailroom"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return
        if (!mailPanelOpen || settingsOpen || assistantOpen || event.currentTarget.querySelector(':popover-open')) return
        event.preventDefault()
        closePanel()
      }}
    >
      <RoomToolbar
        session={session}
        canZoomOut={zoomStep > 0}
        canZoomIn={zoomStep < zoomLevels.length - 1}
        onZoom={(direction) => setZoomStep((step) => Math.max(0, Math.min(zoomLevels.length - 1, step + direction)))}
        onSettings={() => setSettingsOpen(true)}
      />
      <RoomScene
        active={assistantOpen ? 'assistant' : active}
        zoom={zoomLevels[zoomStep]}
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
          </>
        )}
      </section>
      <RoomAssistant
        open={assistantOpen}
        started={assistantStarted}
        userId={userId}
        signIn={assistantOpen && signIn}
        onClose={() => setAssistantOpen(false)}
        onUseDraft={(draft) => {
          if (!composeForm.current?.loadDraft(draft)) return false
          setAssistantOpen(false)
          setActive('compose')
          return true
        }}
      />
      <RoomDialog
        id="room-settings"
        className="room-settings"
        label="Settings"
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      >
        <header className="room-panel-heading">
          <h1>Settings</h1>
          <button type="button" className="room-close" aria-label="Close settings" onClick={() => setSettingsOpen(false)}>×</button>
        </header>
      </RoomDialog>
    </main>
  )
}
