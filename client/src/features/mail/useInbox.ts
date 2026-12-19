import { useEffect, useState } from 'react'
import { HttpError } from '../../lib/http'
import { getInbox } from './api'
import type { InboxPage, MailFolder } from './types'

const emptyPage: InboxPage = { messages: [], nextPageToken: null }
const densityKey = 'mini-mailroom.mail-density'

function readCollapsed() {
  try {
    return localStorage.getItem(densityKey) === 'collapsed'
  } catch {
    return false
  }
}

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
  const [collapsed, setCollapsed] = useState(readCollapsed)

  function toggleDensity() {
    setCollapsed(!collapsed)
    try {
      localStorage.setItem(densityKey, collapsed ? 'expanded' : 'collapsed')
    } catch {
      // The toggle still works when browser storage is disabled.
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    async function loadInbox() {
      setLoading(true)
      setFailure(null)
      try {
        const data = await getInbox(pageToken, controller.signal, folder, unread, labelId, search)
        if (controller.signal.aborted) return
        // Opening the last unread message can empty a later page while
        // the reader is open. Return to the preceding page in that filter.
        if (pageToken && !data.messages.length && !data.nextPageToken) {
          setHistory(current => current.scope === scope && current.tokens.at(-1) === pageToken
            ? { scope, tokens: current.tokens.slice(0, -1) }
            : current)
        } else {
          setResult({ scope, pageToken, page: data })
        }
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
    collapsed, toggleDensity,
  }
}
