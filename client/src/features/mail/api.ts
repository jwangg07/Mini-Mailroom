import { HttpError, requestJson } from '../../lib/http'
import type {
  AssistantExchange,
  AssistantReply,
  InboxPage,
  MailDraft,
  MailFolder,
  MailLabel,
  MailMessage,
} from './types'

const mailRequestFailed = 'Mail request failed. Please try again.'

export function getInbox(
  pageToken: string,
  signal: AbortSignal,
  folder: MailFolder = 'inbox',
  unread = false,
  labelId?: string,
  search = '',
): Promise<InboxPage> {
  if (search) {
    return postMail('/api/mail/search', {
      folder, unread, query: search, label_id: labelId, page_token: pageToken,
    }, signal)
  }
  const query = new URLSearchParams({ page_token: pageToken })
  if (folder !== 'inbox') query.set('folder', folder)
  if (unread) query.set('unread', 'true')
  if (labelId) query.set('label_id', labelId)
  return requestJson(
    `/api/mail/messages?${query}`,
    { signal },
    mailRequestFailed,
  )
}

export function getMessage(
  id: string,
  signal: AbortSignal,
): Promise<MailMessage> {
  return requestJson(
    `/api/mail/messages/${encodeURIComponent(id)}`,
    { signal },
    mailRequestFailed,
  )
}

export function getLabels(signal: AbortSignal): Promise<MailLabel[]> {
  return requestJson('/api/mail/labels', { signal }, mailRequestFailed)
}

function postMail<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  return requestJson<T>(
    path,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mailroom-Request': '1',
      },
      body: JSON.stringify(body),
      signal,
    },
    mailRequestFailed,
  )
}

export function getInlineImages(id: string, attachmentIds: string[], signal: AbortSignal) {
  return postMail<Record<string, string>>(
    `/api/mail/messages/${encodeURIComponent(id)}/inline-images`,
    { attachment_ids: attachmentIds },
    signal,
  )
}

export function getContactPhotos(addresses: string[]) {
  return postMail<Record<string, string>>('/api/mail/contact-photos', { addresses })
}

export function changeLabel(id: string, labelId: string, applied: boolean) {
  return postMail<{ labelIds: string[] }>(
    `/api/mail/messages/${encodeURIComponent(id)}/labels`,
    { label_id: labelId, applied },
  )
}

export async function trashMessage(id: string): Promise<void> {
  await postMail(`/api/mail/messages/${encodeURIComponent(id)}/trash`)
}

export function restoreMessage(id: string) {
  return postMail<{ id: string, labelIds: string[] }>(`/api/mail/messages/${encodeURIComponent(id)}/restore`)
}

// A failed transport can mean that only the receipt was lost. Never
// automatically retry a send, or discard the draft in that case.
export function sendFailure(reason: unknown) {
  return reason instanceof HttpError && reason.status < 500
    ? reason.message : 'Delivery uncertain. Check Sent in Gmail before trying again.'
}

export function sendReply(id: string, to: string, body: string) {
  return postMail<{ id: string }>(`/api/mail/messages/${encodeURIComponent(id)}/reply`, { to, body })
}

export async function sendMail(draft: MailDraft): Promise<void> {
  await postMail('/api/mail/send', draft)
}

export function askAssistant(
  request: {
    prompt: string
    history: AssistantExchange[]
    message_id?: string
    draft?: MailDraft | 'sent' | 'uncertain' | 'compose'
    include_activity?: boolean
  },
  signal: AbortSignal,
): Promise<AssistantReply> {
  return postMail('/api/mail/assistant', request, signal)
}
