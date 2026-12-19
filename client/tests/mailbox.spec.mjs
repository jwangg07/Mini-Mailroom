import { expect, test } from '@playwright/test'

const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const station = (page, name) => button(page.getByRole('group', { name: 'Mailroom furniture' }), name)
  .locator('.room-furniture-label')
const section = (page, name) => button(page.getByRole('navigation', { name: 'Mailbox' }), name)

async function mailbox(page, { delayRead, failOpen = false } = {}) {
  const user = { id: '1', email: 'alex@example.com', name: 'Alex' }
  const message = {
    id: 'abc', from: 'Sam <sam@example.com>', to: user.email, subject: 'The garden',
    date: '2026-12-10T15:00:00Z', snippet: 'Bring basil', body: 'Bring basil',
    labelIds: ['INBOX', 'UNREAD'], replyTo: 'sam@example.com',
  }
  const writes = []
  await page.route('/auth/me', route => route.fulfill({ json: { user } }))
  await page.route('/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const respond = json => route.fulfill({ json })
    if (path === '/api/mail/labels') return respond([])
    if (path === '/api/mail/messages') {
      const folder = url.searchParams.get('folder') ?? 'inbox'
      const unread = message.labelIds.includes('UNREAD')
      const matches = message.labelIds.includes(folder.toUpperCase()) &&
        (!url.searchParams.has('unread') || unread)
      return respond({ messages: matches ? [{ ...message, unread }] : [], nextPageToken: null })
    }
    if (path === '/api/mail/messages/abc') {
      if (failOpen) return route.fulfill({ status: 503, json: { detail: 'Unavailable' } })
      return respond(message)
    }
    expect(request.method()).toBe('POST')
    expect(request.headers()['x-mailroom-request']).toBe('1')
    if (path === '/api/mail/messages/abc/labels') {
      const { label_id: label, applied } = request.postDataJSON()
      writes.push([label, applied])
      if (label === 'UNREAD' && !applied) await delayRead
      message.labelIds = message.labelIds.filter(value => value !== label)
      if (applied) message.labelIds.push(label)
    } else if (path === '/api/mail/messages/abc/trash') {
      writes.push('trash')
      message.labelIds = ['TRASH']
    } else {
      throw new Error('Unexpected API call to ' + path)
    }
    return respond(message)
  })
  await page.goto('/')
  await expect(page.locator('.room-account-button')).toBeVisible()
  return writes
}

test('furniture opens the shared mailbox and switching folders keeps the draft and density', async ({ page }) => {
  const writes = await mailbox(page)
  await station(page, 'Sent').click()
  await expect(section(page, 'Sent')).toHaveAttribute('aria-current', 'page')
  await section(page, 'Compose').click()
  await page.getByLabel('Subject', { exact: true }).fill('In progress')
  await section(page, 'Inbox').click()
  const row = page.locator('.message-row')
  await expect(row.locator('.mail-avatar')).toBeVisible()
  const height = (await row.boundingBox()).height
  await button(page, 'Collapse messages').click()
  await expect(row.locator('.mail-avatar, .message-snippet')).toHaveCount(0)
  expect((await row.boundingBox()).height).toBeLessThan(height)
  await section(page, 'Trash').click()
  await section(page, 'Folders').click()
  await expect(button(page, 'Starred')).toBeVisible()
  await section(page, 'Compose').click()
  await expect(page.getByLabel('Subject', { exact: true })).toHaveValue('In progress')
  await section(page, 'Inbox').click()
  await button(page, 'Expand messages').click()
  await expect(row.locator('.message-snippet')).toBeVisible()
  expect(writes).toEqual([])
})

test('an immediate mark unread takes precedence over a slow automatic read', async ({ page }) => {
  const read = Promise.withResolvers()
  const writes = await mailbox(page, { delayRead: read.promise })
  await station(page, 'Inbox').click()
  await page.locator('.message-row').click()
  await expect.poll(() => writes).toEqual([['UNREAD', false]])
  await button(page, 'Mark as unread').click()
  read.resolve()
  await expect(button(page, 'Mark as read')).toBeEnabled()
  await section(page, 'Inbox').click()
  await expect(page.locator('.message-row')).toHaveClass(/unread/)
  expect(writes).toEqual([['UNREAD', false], ['UNREAD', true]])
})

test('a failed open leaves the message unread', async ({ page }) => {
  const writes = await mailbox(page, { failOpen: true })
  await station(page, 'Inbox').click()
  await page.locator('.message-row').click()
  await expect(page.getByRole('alert')).toContainText('Unavailable')
  await button(page, 'Back to Inbox').click()
  await expect(page.locator('.message-row')).toHaveClass(/unread/)
  expect(writes).toEqual([])
})

test('hover actions change status, archive and undo without opening a message', async ({ page }) => {
  const writes = await mailbox(page)
  await station(page, 'Inbox').click()
  await page.locator('.message-row').hover()
  await button(page, 'Mark as read').click()
  await button(page, 'Mark as unread').click()
  await button(page, 'Archive').click()
  await expect(page.locator('.message-row')).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(page.locator('.message-row')).toBeVisible()
  expect(writes).toEqual([['UNREAD', false], ['UNREAD', true], ['INBOX', false], ['INBOX', true]])
})

test.describe('phone', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 720 } })

  test('zoom keeps the room in view and compact rows offer touch actions', async ({ page }) => {
    const writes = await mailbox(page)
    await button(page, 'Zoom in').tap()
    await button(page, 'Zoom in').tap()
    await expect(page.locator('.room-stage')).toHaveCSS('overflow', 'clip')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.documentElement.scrollHeight <= innerHeight)).toBe(true)
    await station(page, 'Inbox').tap()
    await button(page, 'Collapse messages').tap()
    await page.getByRole('button', { name: /Quick actions/ }).tap()
    await button(page, 'Move to Trash').tap()
    await expect(page.getByText('Moved to Trash.')).toBeVisible()
    await section(page, 'Trash').tap()
    await expect(page.locator('.message-row')).toContainText('The garden')
    expect(writes).toEqual(['trash'])
  })
})
