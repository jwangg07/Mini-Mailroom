import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { changeLabel, getLabels, getMessage, restoreMessage, trashMessage } from './api'
import type { MailLabel, MailMessage, MessageLabelUpdate } from './types'

export type MoveAction = 'trash' | 'archive' | 'inbox' | 'restore'
export type MessageAction = MoveAction | { id: string; applied: boolean }
type UpdateSource = 'open' | 'reader' | 'row'

type ReaderOptions = {
  onRemove?: (id: string, action: MoveAction) => void
  onLabels?: (id: string, labelIds: string[], source: UpdateSource) => void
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
  const readUpdates = useRef(new Map<string, Promise<void>>())
  const labelHandler = useRef(onLabels)

  useEffect(() => () => activeMessage.current?.abort(), [])
  // A background read update can finish after a filter change.
  useLayoutEffect(() => { labelHandler.current = onLabels }, [onLabels])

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

  function syncLabels(id: string, labelIds: string[], source: UpdateSource) {
    labelHandler.current?.(id, labelIds, source)
    setSelected(current => current?.id === id ? { ...current, labelIds } : current)
  }

  function markRead(id: string) {
    const pending = readUpdates.current.get(id)
    if (pending) return pending
    // Reading should never hold up Back, Next or opening a different email.
    const update = changeLabel(id, 'UNREAD', false)
      .then(({ labelIds }) => syncLabels(id, labelIds, activeMessage.current ? 'open' : 'row'))
      .finally(() => { readUpdates.current.delete(id) })
    readUpdates.current.set(id, update)
    return update
  }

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
      if (controller.signal.aborted) return
      setOpeningId(null)
      if (!message.labelIds.includes('UNREAD')) {
        setSelected(message)
        return
      }
      // Show Mark as unread straight away, but only change the list after
      // Gmail confirms. Keep the message open if synchronization fails.
      setSelected({ ...message, labelIds: message.labelIds.filter(label => label !== 'UNREAD') })
      try {
        await markRead(id)
      } catch (reason) {
        if (controller.signal.aborted) return
        setSelected(message)
        reportError(`Couldn’t mark as read. ${reason instanceof Error ? reason.message : 'Please try again.'}`)
      }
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
    activeMessage.current = null
    setSelected(null)
    setOpeningId(null)
    setError('')
    onClose?.()
  }

  async function saveChange(
    id: string,
    action: MessageAction,
    source: 'reader' | 'row',
    reportError: (message: string) => void,
  ) {
    if (updatePending.current) {
      reportError('Finish the current mailbox update and try again.')
      return false
    }
    updatePending.current = true
    setUpdating(true)
    setError('')
    try {
      // A manual change to this message must land after its automatic read.
      const pending = readUpdates.current.get(id)
      if (pending) {
        await pending.catch(() => undefined)
        setError('')
      }
      if (typeof action === 'string') {
        if (action === 'trash') await trashMessage(id)
        else if (action === 'restore') await restoreMessage(id)
        else await changeLabel(id, 'INBOX', action === 'inbox')
        if (selected?.id === id) closeMessage()
        onRemove?.(id, action)
      } else {
        const { labelIds } = await changeLabel(id, action.id, action.applied)
        syncLabels(id, labelIds, source)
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

  function updateMessage(action: MessageAction, reportError: (message: string) => void = setError) {
    if (!selected) return Promise.resolve(false)
    return saveChange(selected.id, action, 'reader', reportError)
  }

  function updateRow(id: string, action: MessageAction, reportError: (message: string) => void) {
    return saveChange(id, action, 'row', reportError)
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
    openMessage, closeMessage, updateMessage, updateRow, applyLabelUpdates,
    retryLabels: () => setLabelsError(''),
  }
}
