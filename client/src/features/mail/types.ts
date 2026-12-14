export type MailFolder = 'inbox' | 'sent' | 'archive' | 'trash' | 'starred' | 'label'

export type MailSummary = {
  id: string
  threadId?: string | null
  from: string
  to?: string
  subject: string
  date: string
  snippet: string
  unread: boolean
  starred: boolean
}

export type MailMessage = {
  id: string
  from: string
  subject: string
  to: string
  cc: string
  date: string
  threadId: string | null
  replyTo: string | null
  body: string
  hasPlainText: boolean
  html: string | null
  labelIds: string[]
  inlineImages: Record<string, InlineImage>
  attachments: { name: string, size: number | null }[]
}

type InlineImage = {
  mimeType: string
  data?: string
  attachmentId?: string
}

export type MailLabel = {
  id: string
  name: string
}

export type InboxPage = {
  messages: MailSummary[]
  nextPageToken: string | null
}

export type MailDraft = {
  to: string
  subject: string
  body: string
}

export type AssistantExchange = {
  prompt: string
  answer: string
}

export type AssistantAction =
  | { kind: 'draft'; to?: string; subject: string; body: string }
  | { kind: 'label'; message_id: string; label_id: string; label_name: string }

export type MessageLabelUpdate = {
  message_id: string
  label_ids: string[]
}

export type AssistantReply = {
  answer: string
  actions?: AssistantAction[]
  label_updates?: MessageLabelUpdate[]
  draft_delivery?: 'sent' | 'uncertain'
  activity?: { tool: string; status: 'returned' | 'error' }[]
}
