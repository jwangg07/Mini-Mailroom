import { useEffect, useRef, useState } from 'react'
import type { useSession } from '../auth/useSession'
import ComposeForm from '../mail/ComposeForm'
import type { ComposeFormHandle } from '../mail/ComposeForm'
import { MailTool } from '../mail/MailIcon'
import { ReplyProvider } from '../mail/ReplyBox'
import MailNavigation from './MailNavigation'
import { useAssistantSheet } from './assistantModel'
import RoomAssistant from './RoomAssistant'
import RoomArtwork from './RoomArtwork'
import type { RoomAppearance } from './roomAppearance'
import RoomFolder from './RoomFolder'
import RoomOrganizer from './RoomOrganizer'
import RoomScene from './RoomScene'
import RoomSettings from './RoomSettings'
import RoomToolbar from './RoomToolbar'
import { readRoomAppearance, saveRoomAppearance } from './roomAppearance'
import { stations } from './roomLayout'
import { useRoomPicture } from './useRoomPicture'
import type { Station } from './roomLayout'
import '../mail/mail.css'
import './room.css'
import './roomMail.css'

type Session = ReturnType<typeof useSession>
type MailStation = Exclude<Station, 'assistant'>
const minZoom = -1
const maxZoom = 2

const introductions = {
  inbox: 'Read, star, and reply to your mail from the inbox shelf.',
  compose: 'Write a new message at the desk and send it from your Gmail account.',
  organizer: 'Browse your folders, starred messages, and Gmail labels.',
  sent: 'Find messages you’ve sent and follow up on a conversation.',
  trash: 'Review discarded mail and restore messages you still need.',
}

function GuestPanel({ station, appearance }: { station: MailStation, appearance: RoomAppearance }) {
  const carrier = useRoomPicture(appearance, 'mail-carrier')
  return (
    <div className="room-panel-scroll room-auth">
      <RoomArtwork picture={carrier} />
      <h2>Connect Gmail</h2>
      <p>{introductions[station]}</p>
      <a className="google-button" href="/auth/google/login">Sign in with Google</a>
    </div>
  )
}

export default function IsometricMailroom({ session }: { session: Session }) {
  const [active, setActive] = useState<MailStation | null>(null)
  const [task, setTask] = useState<{ station: Station; source: Station } | null>(null)
  const [assistantStarted, setAssistantStarted] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [appearance, setAppearance] = useState(readRoomAppearance)
  const picture = useRoomPicture(appearance)
  const live = useRoomPicture(appearance, undefined, true)
  const sheet = useAssistantSheet(appearance.furnitureColors['seated-assistant'])
  const [zoomStep, setZoomStep] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const composeForm = useRef<ComposeFormHandle>(null)
  const buttons = useRef<Partial<Record<Station, HTMLButtonElement>>>({})
  const userId = session.user?.id
  const mailPanelOpen = active !== null
  const directFolder = active === 'inbox' || active === 'sent' || active === 'trash' ? active : null
  const title = active === 'compose' ? 'New message' : active ? stations[active].label : ''

  useEffect(() => {
    if (active && (active !== 'compose' || !userId)) {
      panelRef.current?.focus({ preventScroll: true })
    }
  }, [active, userId])

  useEffect(() => saveRoomAppearance(appearance), [appearance])

  function startTask(station: Station | null) {
    setTask(station && { station, source: station })
  }

  function onTask(station: Station) {
    // A late response from a closed panel must not interrupt a newer task.
    const source = assistantOpen ? 'assistant' : active
    setTask((current) => current && current.source === source ? { ...current, station } : current)
  }

  function closePanel() {
    setTask(null)
    const previous = active
    setExpanded(false)
    setActive(null)
    if (previous) requestAnimationFrame(() => buttons.current[previous]?.focus({ preventScroll: true }))
  }

  function toggleStation(station: Station) {
    if (active === station) closePanel()
    else navigate(station)
  }

  function navigate(station: Station) {
    if (station === 'assistant') {
      startTask(station)
      setAssistantStarted(true)
      setAssistantOpen(true)
      return
    }
    setActive(station)
    startTask(station)
  }

  const panelActions = (
    <>
      <MailTool className="panel-expand" icon={expanded ? 'shrink' : 'expand'}
        label={expanded ? 'Show room' : 'Expand panel'} aria-pressed={expanded}
        onClick={() => setExpanded(value => !value)} />
      <MailTool icon="close" label="Close panel" onClick={closePanel} />
    </>
  )
  const navigation = active && { active, onNavigate: navigate, panelActions }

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
      data-expanded={expanded && mailPanelOpen}
      data-view={appearance.windowView}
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
        canZoomOut={zoomStep > minZoom}
        canZoomIn={zoomStep < maxZoom}
        onZoom={(direction) => setZoomStep((step) => Math.max(minZoom, Math.min(maxZoom, step + direction)))}
        showLabels={appearance.showLabels}
        onToggleLabels={() => setAppearance(current => ({ ...current, showLabels: !current.showLabels }))}
        onSettings={() => {
          if (picture.failed) picture.retry()
          setSettingsOpen(true)
        }}
      />
      <RoomScene
        active={assistantOpen ? 'assistant' : active}
        picture={live}
        task={task}
        sheet={sheet}
        showLabels={appearance.showLabels}
        zoomStep={zoomStep}
        onToggle={toggleStation}
        registerButton={(station, button) => {
          if (button) buttons.current[station] = button
          else delete buttons.current[station]
        }}
      />
      <section
        id="room-mail-panel"
        className="room-panel"
        aria-label={title}
        ref={panelRef}
        tabIndex={-1}
        hidden={!mailPanelOpen}
      >
        {navigation && (!userId || active === 'compose') && (
          <MailNavigation {...navigation} />
        )}
        {active && !userId && (session.loading ? signIn : <GuestPanel station={active} appearance={appearance} />)}
        {userId && (
          <ReplyProvider key={userId}>
            {navigation && directFolder && (
              <RoomFolder onTask={onTask} key={directFolder} folder={directFolder}
                title={stations[directFolder].label} navigation={navigation} />
            )}
            {navigation && active === 'organizer' && <RoomOrganizer onTask={onTask} navigation={navigation} />}
            <div className="room-panel-scroll room-composer" hidden={active !== 'compose'}>
              <ComposeForm key={userId} ref={composeForm} open={active === 'compose'} onSent={() => onTask('sent')} />
            </div>
          </ReplyProvider>
        )}
      </section>
      <RoomAssistant
        sheet={sheet}
        daylight={appearance.windowView === 'daylight'}
        open={assistantOpen}
        started={assistantStarted}
        userId={userId}
        signIn={assistantOpen && signIn}
        onTask={onTask}
        onClose={() => {
          setAssistantOpen(false)
          startTask(active)
        }}
        onUseDraft={(draft) => {
          if (!composeForm.current?.loadDraft(draft)) return false
          setAssistantOpen(false)
          navigate('compose')
          return true
        }}
      />
      <RoomSettings
        picture={picture}
        appearance={appearance}
        open={settingsOpen}
        onChange={setAppearance}
        onClose={() => setSettingsOpen(false)}
      />
    </main>
  )
}
