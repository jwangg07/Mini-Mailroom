import { useEffect, useRef, useState } from 'react'
import { changeLabel, getLabels, getMessage, restoreMessage, trashMessage } from './api'
import type { MailLabel, MailMessage, MessageLabelUpdate } from './types'

export type MoveAction = 'trash' | 'archive' | 'inbox' | 'restore'

type ReaderOptions = {
  onRemove?: (id: string, action: MoveAction) => void
  onLabels?: (id: string, labelIds: string[]) => void
  onClose?: () => void
  loadLabels?: boolean
}

export function useMessageReader({ onRemove, onLabels, onClose, loadLabels = true }: ReaderOptions = {}) {
  const [selected, setSelected] = useState<MailMessage | null>(null)
  const [labels, setLabels] = useState<MailLabel[] | null>(null)
  const [labelsError, setLabelsError] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState('')
  const activeMessage = useRef<AbortController | null>(null)
  const updatePending = useRef(false)

  useEffect(() => () => activeMessage.current?.abort(), [])

  const needsLabels = loadLabels && selected !== null && labels === null && !labelsError
  useEffect(() => {
    if (!needsLabels) return
    const controller = new AbortController()
    void getLabels(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setLabels(result)
          setLabelsError('')
        }
      },
      (reason) => {
        if (!controller.signal.aborted) {
          setLabelsError(
            reason instanceof Error ? reason.message : 'Could not load labels.',
          )
        }
      },
    )
    return () => controller.abort()
  }, [needsLabels])

  async function openMessage(id: string, reportError: (message: string) => void = setError) {
    if (updatePending.current) return
    activeMessage.current?.abort()
    const controller = new AbortController()
    activeMessage.current = controller
    setOpeningId(id)
    setLabelsError('')
    setSelected(null)
    setError('')
    try {
      const message = await getMessage(id, controller.signal)
      if (!controller.signal.aborted) setSelected(message)
    } catch (reason) {
      if (!controller.signal.aborted)
        reportError(
          reason instanceof Error ? reason.message : 'Could not open message.',
        )
    } finally {
      if (!controller.signal.aborted) setOpeningId(null)
    }
  }

  function closeMessage() {
    activeMessage.current?.abort()
    setSelected(null)
    setOpeningId(null)
    setError('')
    onClose?.()
  }

  async function updateMessage(
    action: MoveAction | { id: string; applied: boolean },
    reportError: (message: string) => void = setError,
  ) {
    if (!selected || updatePending.current) {
      reportError('Finish the current mailbox update and try again.')
      return false
    }
    updatePending.current = true
    setUpdating(true)
    setError('')
    try {
      if (typeof action === 'string') {
        if (action === 'trash') await trashMessage(selected.id)
        else if (action === 'restore') await restoreMessage(selected.id)
        else await changeLabel(selected.id, 'INBOX', action === 'inbox')
        closeMessage()
        onRemove?.(selected.id, action)
      } else {
        const { labelIds } = await changeLabel(
          selected.id,
          action.id,
          action.applied,
        )
        onLabels?.(selected.id, labelIds)
        setSelected((current) => current?.id === selected.id ? { ...current, labelIds } : current)
      }
      return true
    } catch (reason) {
      reportError(
        reason instanceof Error ? reason.message : 'Could not update message.',
      )
      return false
    } finally {
      updatePending.current = false
      setUpdating(false)
    }
  }

  function applyLabelUpdates(updates: MessageLabelUpdate[]) {
    if (updatePending.current) return
    setSelected((current) => {
      if (!current) return current
      const update = updates.find(({ message_id }) => message_id === current.id)
      return update ? { ...current, labelIds: update.label_ids } : current
    })
  }

  return {
    selected, labels, labelsError, openingId, updating, error,
    openMessage, closeMessage, updateMessage, applyLabelUpdates,
    retryLabels: () => setLabelsError(''),
  }
}
