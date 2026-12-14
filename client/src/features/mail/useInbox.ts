import { useEffect, useState } from 'react'
import { HttpError } from '../../lib/http'
import { getInbox } from './api'
import type { InboxPage, MailFolder } from './types'

const emptyPage: InboxPage = { messages: [], nextPageToken: null }

export function useInbox(folder: MailFolder = 'inbox', unread = false, labelId?: string, search = '') {
  const scope = JSON.stringify([folder, labelId, unread, search])
  const [history, setHistory] = useState({ scope, tokens: [''] })
  // Gmail supplies only a next-page token. Keep the return path in memory
  // for this exact filter, never pass a token to a different search.
  if (history.scope !== scope) setHistory({ scope, tokens: [''] })
  const { tokens } = history
  const pageToken = tokens.at(-1) ?? ''
  const [result, setResult] = useState({ scope, pageToken, page: emptyPage })
  const page = result.scope === scope && result.pageToken === pageToken ? result.page : emptyPage
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<Error | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function loadInbox() {
      setLoading(true)
      setFailure(null)
      try {
        const data = await getInbox(pageToken, controller.signal, folder, unread, labelId, search)
        if (!controller.signal.aborted) setResult({ scope, pageToken, page: data })
      } catch (reason) {
        if (!controller.signal.aborted) {
          setFailure(reason instanceof Error ? reason : new Error('Could not load messages.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadInbox()
    return () => controller.abort()
  }, [folder, unread, labelId, search, pageToken, reload, scope])

  function reloadPage() {
    setReload(value => value + 1)
  }

  function refreshInbox() {
    setHistory({ scope, tokens: [''] })
    reloadPage()
  }

  function removeMessage(id: string) {
    setResult(current => ({
      ...current,
      page: { ...current.page, messages: current.page.messages.filter(message => message.id !== id) },
    }))
    if (page.messages.length === 1 && pageToken && !page.nextPageToken) showNewerMessages()
    else reloadPage()
  }

  function syncLabels(id: string, labelIds: string[]) {
    setResult(current => ({
      ...current,
      page: {
        ...current.page,
        messages: current.page.messages.map(message => message.id === id
          ? { ...message, unread: labelIds.includes('UNREAD'), starred: labelIds.includes('STARRED') }
          : message),
      },
    }))
  }

  function showOlderMessages() {
    if (page.nextPageToken) setHistory({ scope, tokens: [...tokens, page.nextPageToken] })
  }

  function showNewerMessages() {
    if (tokens.length > 1) setHistory({ scope, tokens: tokens.slice(0, -1) })
  }

  return {
    page, pageToken, pageNumber: tokens.length, loading, refreshInbox,
    error: failure?.message ?? '',
    status: failure instanceof HttpError ? failure.status : undefined,
    reloadPage, removeMessage, syncLabels, showOlderMessages, showNewerMessages,
  }
}
