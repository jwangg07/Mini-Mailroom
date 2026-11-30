import { lazy, Suspense, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { MailDraft } from '../mail/types'
import { useMessageReader } from '../mail/useMessageReader'
import RoomDialog from './RoomDialog'
import { roomLayout } from './roomLayout'
import './roomAssistant.css'

const AssistantChat = lazy(() => import('../mail/AssistantChat'))

type DialogueProps = {
  open: boolean
  onClose: () => void
  onUseDraft: (draft: MailDraft) => boolean
}

type RoomAssistantProps = DialogueProps & {
  started: boolean
  userId?: string
  signIn: ReactNode
}

export default function RoomAssistant({ open, onClose, onUseDraft, started, userId, signIn }: RoomAssistantProps) {
  const guestHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (open && !userId) guestHeading.current?.focus({ preventScroll: true })
  }, [open, userId])

  return (
    <RoomDialog
      id="room-assistant-dialogue"
      className="room-assistant-frame"
      label="Assistant dialogue"
      open={open}
      onClose={onClose}
    >
      <div className="room-assistant-portrait" aria-hidden="true">
        <div className="room-portrait-window">
          <img src={roomLayout.image} alt="" draggable={false} />
        </div>
      </div>
      {userId ? started && (
        <Suspense fallback={<p className="room-assistant-loading" role="status">Opening conversation…</p>}>
          <SignedInDialogue key={userId} open={open} onClose={onClose} onUseDraft={onUseDraft} />
        </Suspense>
      ) : (
        <div className="room-assistant-guest">
          <header className="room-panel-heading">
            <h1 tabIndex={-1} ref={guestHeading}>Mail assistant</h1>
            <button type="button" className="room-close" aria-label="Close assistant" onClick={onClose}>×</button>
          </header>
          <div className="room-panel-scroll">
            <p className="room-assistant-welcome">Evening! Connect Gmail and I can help you sort your mail.</p>
            {signIn}
          </div>
        </div>
      )}
    </RoomDialog>
  )
}

function SignedInDialogue({ open, onClose, onUseDraft }: DialogueProps) {
  const reader = useMessageReader({ loadLabels: false })

  return (
    <AssistantChat
      variant="dialogue"
      open={open}
      selected={reader.selected}
      updating={reader.updating || reader.openingId !== null}
      onClose={onClose}
      onUseDraft={onUseDraft}
      onOpenMessage={reader.openMessage}
      onLabelsUpdated={reader.applyLabelUpdates}
      onChangeLabel={(messageId, labelId, applied, reportError) => {
        if (reader.selected?.id === messageId) {
          return reader.updateMessage({ id: labelId, applied }, reportError)
        }
        reportError('Open the email you want to update first.')
        return Promise.resolve(false)
      }}
    />
  )
}
