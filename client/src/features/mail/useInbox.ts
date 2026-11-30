import { useEffect, useState } from 'react'
import { getInbox } from './api'
import type { InboxPage, MailFolder } from './types'

const emptyPage: InboxPage = { messages: [], nextPageToken: null }

export function useInbox(folder: MailFolder = 'inbox', unread = false, labelId?: string) {
  const scope = `${folder}:${labelId ?? ''}:${unread}`
  const [result, setResult] = useState({ scope, page: emptyPage })
  const page = result.scope === scope ? result.page : emptyPage
  const [pageToken, setPageToken] = useState('')
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function loadInbox() {
      setLoading(true)
      setError('')
      try {
        const result = await getInbox(pageToken, controller.signal, folder, unread, labelId)
        if (!controller.signal.aborted) setResult({ scope, page: result })
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error ? reason.message : 'Could not load messages.',
          )
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadInbox()
    // Paging, refresh, and unmount must not let an older response replace this page.
    return () => controller.abort()
  }, [folder, unread, labelId, pageToken, reload, scope])

  function refreshInbox() {
    setPageToken('')
    setReload((value) => value + 1)
  }

  function removeMessage(id: string) {
    setResult((current) => ({
      ...current,
      page: {
        ...current.page,
        messages: current.page.messages.filter((message) => message.id !== id),
      },
    }))
    setReload((value) => value + 1)
  }

  function showOlderMessages() {
    if (page.nextPageToken) setPageToken(page.nextPageToken)
  }

  return {
    page,
    pageToken,
    loading,
    error,
    refreshInbox,
    removeMessage,
    showOlderMessages,
  }
}
