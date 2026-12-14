import assert from 'node:assert/strict'
import test from 'node:test'
import {
  correspondent, displayDate, fileSize, gmailUrl, snippetText, splitQuote, textLinks,
} from '../src/features/mail/mailPresentation.ts'

test('name stamps handle bare mailboxes, quoted names and Unicode', () => {
  const tag = correspondent('"Müller, Léa" <lea@example.com>')
  assert.equal(tag.name, 'Müller, Léa')
  assert.equal(tag.address, 'lea@example.com')
  assert.equal(tag.initial, 'M')
  assert.equal(tag.tone, correspondent('"Müller, Léa" <work@example.com>').tone)
  assert.equal(correspondent(' <one@example.com> ').name, 'one@example.com')
  assert.equal(correspondent('').initial, '?')
  assert.equal(correspondent('🌻 Sun <sun@example.com>').initial, '🌻')
  const group = 'A <first@example.com>, B <second@example.com>'
  assert.equal(correspondent(group).name, group)
})

test('local dates distinguish today, older mail and invalid headers', () => {
  const now = new Date(2026, 1, 3, 17, 15)
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
  const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  const earlier = new Date(2025, 11, 31, 15)
  assert.equal(displayDate(now.toUTCString(), false, now), time.format(now))
  assert.equal(displayDate(earlier.toISOString(), false, now), date.format(earlier))
  assert.equal(displayDate(now.toISOString(), true, now), date.format(now) + ' · ' + time.format(now))
  assert.equal(displayDate('unknown'), '')
})

test('Gmail snippets are decoded once and displayed as text', () => {
  assert.equal(snippetText('Pine &amp; Rose &#39;24'), "Pine & Rose '24")
  assert.equal(snippetText('&lt;Hello&gt; &amp;lt;'), '<Hello> &lt;')
})

test('only a trailing quoted reply is folded and remains available to read', () => {
  assert.deepEqual(splitQuote('Done!\r\n\r\nOn Sun, Jo wrote:\r\n> Could you check?\r\n> Thanks.\r\n'), {
    text: 'Done!', quote: 'On Sun, Jo wrote:\n> Could you check?\n> Thanks.',
  })
  for (const text of [
    '> A quote\n> with no reply',
    'New text\n> First line\n> Second line\nMy inline reply.',
    'A comparison\n> 10',
    'Forwarded message\nPlease call me.',
  ]) assert.deepEqual(splitQuote(text), { text })
})

test('plain text links have explicit web destinations, bounded rendering, and exact offsets', () => {
  const sample = 'Try (https://example.org/a), http://example.com/b_(1). mailto:name@example.com'
  const links = textLinks(sample)
  assert.deepEqual(links.map(link => link.url), ['https://example.org/a', 'http://example.com/b_(1)'])
  for (const { start, url } of links) assert.equal(sample.slice(start, start + url.length), url)
  assert.deepEqual(textLinks('javascript:void(0) data:text/plain,hi https://'), [])
  assert.equal(textLinks('https://example.com '.repeat(1000)).length, 200)
})

test('attachment sizes and Gmail fallback links handle incomplete metadata', () => {
  assert.equal(fileSize(null), '')
  assert.equal(fileSize(0), '0 B')
  assert.equal(fileSize(8192), '8 KB')
  assert.equal(fileSize(1572864), '1.5 MB')
  const url = new URL(gmailUrl('abc/?from=x'))
  assert.equal(url.origin, 'https://mail.google.com')
  assert.equal(url.search, '')
  assert.equal(url.hash, '#all/abc%2F%3Ffrom%3Dx')
})
