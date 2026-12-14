import { lazy, Suspense, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { MailDraft } from '../mail/types'
import { useMessageReader } from '../mail/useMessageReader'
import RoomDialog from './RoomDialog'
import { assistantModel } from './assistantModel'
import { assistantDestination } from './assistantMotion'
import type { Station } from './roomLayout'
import './roomAssistant.css'

const AssistantChat = lazy(() => import('../mail/AssistantChat'))

type DialogueProps = {
  open: boolean
  onClose: () => void
  onUseDraft: (draft: MailDraft) => boolean
  onTask: (station: Station) => void
}

type RoomAssistantProps = DialogueProps & {
  sheet: string
  daylight: boolean
  started: boolean
  userId?: string
  signIn: ReactNode
}

export default function RoomAssistant({ open, onClose, onUseDraft, onTask, sheet, daylight, started, userId, signIn }: RoomAssistantProps) {
  const guestHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (open && !userId) guestHeading.current?.focus({ preventScroll: true })
  }, [open, userId])

  return (
    <RoomDialog
      id="room-assistant-dialogue"
      className="room-assistant-frame"
      label={`${assistantModel.name}, mail assistant`}
      open={open}
      onClose={onClose}
    >
      <div className="room-assistant-portrait" aria-hidden="true">
        <div className="room-portrait-window">
          <img src={sheet} alt="" draggable={false} />
        </div>
        <span>{assistantModel.name}</span>
      </div>
      {userId ? started && (
        <Suspense fallback={<p className="room-assistant-loading" role="status">Opening conversation…</p>}>
          <SignedInDialogue key={userId} open={open} onClose={onClose} onUseDraft={onUseDraft} onTask={onTask} />
        </Suspense>
      ) : (
        <div className="room-assistant-guest">
          <header className="room-panel-heading">
            <h1 tabIndex={-1} ref={guestHeading}>Mail assistant</h1>
            <button type="button" className="room-close" aria-label="Close assistant" onClick={onClose}>×</button>
          </header>
          <div className="room-panel-scroll">
            <p className="room-assistant-welcome">{daylight ? 'Hello' : 'Evening'}, I’m {assistantModel.name}! Connect Gmail and I can help you find letters, sort your mail, and draft replies.</p>
            {signIn}
          </div>
        </div>
      )}
    </RoomDialog>
  )
}

function SignedInDialogue({ open, onClose, onUseDraft, onTask }: DialogueProps) {
  const reader = useMessageReader({ loadLabels: false })

  return (
    <AssistantChat
      variant="dialogue"
      open={open}
      selected={reader.selected}
      updating={reader.updating || reader.openingId !== null}
      onClose={onClose}
      onUseDraft={onUseDraft}
      onActivity={(event) => {
        const destination = assistantDestination(event)
        if (destination) onTask(destination)
      }}
      onOpenMessage={(id, reportError) => {
        onTask('inbox')
        return reader.openMessage(id, reportError)
      }}
      onLabelsUpdated={reader.applyLabelUpdates}
      onChangeLabel={async (messageId, labelId, applied, reportError) => {
        if (reader.selected?.id === messageId) {
          const updated = await reader.updateMessage({ id: labelId, applied }, reportError)
          if (updated) onTask('organizer')
          return updated
        }
        reportError('Open the email you want to update first.')
        return false
      }}
    />
  )
}
