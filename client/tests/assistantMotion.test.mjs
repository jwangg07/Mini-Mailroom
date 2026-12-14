import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assistantDestination, planVisit, seated, strips } from '../src/features/room/assistantMotion.ts'

const actions = {
  inbox: 'read',
  organizer: 'shelf',
  sent: 'post',
  trash: 'toss',
  compose: 'write',
  assistant: 'sit',
}
const position = ({ x, y }) => [x, y]

function poses(visit) {
  return Array.from({ length: Math.ceil(visit.duration / 16) }, (_, i) => visit.sample(i * 16))
}

test('each visit animates its task on the room grid and comes home', () => {
  for (const [station, action] of Object.entries(actions)) {
    const visit = planVisit(seated(), station)
    let previous = seated()
    const frames = new Set()
    for (const pose of poses(visit)) {
      assert.ok(strips.includes(pose.strip))
      assert.ok(Number.isInteger(pose.frame) && pose.frame >= 0 && pose.frame < 8)
      assert.ok(Number.isInteger(pose.x) && Number.isInteger(pose.y))
      assert.ok(Math.hypot(pose.x - previous.x, pose.y - previous.y) <= 3, station)
      if (pose.strip === action) frames.add(pose.frame)
      previous = pose
    }
    assert.ok(frames.size >= 3, station)
    assert.deepEqual(visit.sample(visit.duration + 1), seated(), station)
  }
})

test('the shelf trip uses all four bearings and carries a letter back after collecting it', () => {
  const route = poses(planVisit(seated(), 'inbox'))
  const steps = route.filter(({ strip }) => strip === 'walk' || strip === 'away')
  for (const strip of ['walk', 'away']) {
    const bearings = steps.filter((step) => step.strip === strip).map(({ left }) => left)
    assert.deepEqual(new Set(bearings), new Set([true, false]))
  }
  assert.ok(steps.every(({ frame, left }) => left === (frame >= 4)))
  const reach = route.filter(({ strip }) => strip === 'shelf')
  assert.deepEqual(position(reach[0]), [164, 147])
  assert.equal(reach[0].frame, 0)
  assert.equal(reach.at(-1).frame, 7)
  assert.ok(route.findIndex(({ strip }) => strip === 'read') > route.findLastIndex(({ strip }) => strip === 'shelf'))
})

test('closing the inbox keeps a collected letter in hand on the way home', () => {
  const route = poses(planVisit(seated(), 'inbox'))
  const reading = route.find(({ strip }) => strip === 'read')
  const returning = poses(planVisit(reading, null))
  assert.ok(returning.some(({ strip }) => strip === 'walk'))
  assert.ok(returning.every(({ strip, frame }) => strip === 'sit' || frame >= 4))
})

test('switching stations or closing mid-step starts at the visible position', () => {
  for (const station of Object.keys(actions)) {
    const visit = planVisit(seated(), station)
    for (let ms = 0; ms < visit.duration; ms += 113) {
      const start = visit.sample(ms)
      for (const next of [...Object.keys(actions), null]) {
        const replacement = planVisit(start, next)
        assert.deepEqual(position(replacement.sample(0)), position(start))
        assert.deepEqual(replacement.sample(replacement.duration + 1), seated())
      }
    }
  }
})

test('assistant visits use reported work and never mistake a failed or uncertain send for delivery', () => {
  const sent = { tool: 'send_email', status: 'returned' }
  assert.equal(assistantDestination('request'), 'inbox')
  assert.equal(assistantDestination({ actions: [{ kind: 'draft' }] }), 'compose')
  assert.equal(assistantDestination({ label_updates: [{}] }), 'organizer')
  assert.equal(assistantDestination({ activity: [{ tool: 'list_labels', status: 'returned' }] }), 'organizer')
  assert.equal(assistantDestination('sent'), 'sent')
  assert.equal(assistantDestination({ draft_delivery: 'sent' }), 'sent')
  assert.equal(assistantDestination({ activity: [sent] }), 'sent')
  assert.equal(assistantDestination({ draft_delivery: 'uncertain', activity: [sent] }), null)
  assert.equal(assistantDestination({ activity: [{ ...sent, status: 'error' }] }), null)
  assert.equal(assistantDestination({ answer: 'Email sent.' }), null)
})
