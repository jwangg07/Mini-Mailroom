import type { AssistantReply } from '../mail/types'
import type { Station } from './roomLayout'

// Requests start with a trip to the mail shelf. Only structured results
// redirect the trip. Never infer delivery from a prompt or answer.
export function assistantDestination(event: 'request' | 'sent' | AssistantReply): Station | null {
  if (event === 'request') return 'inbox'
  if (event === 'sent' || event.draft_delivery === 'sent') return 'sent'
  const returned = event.activity?.filter(({ status }) => status === 'returned').map(({ tool }) => tool)
  if (!event.draft_delivery && returned?.some((tool) => tool === 'send_email' || tool === 'send_current_draft')) {
    return 'sent'
  }
  if (event.actions?.some(({ kind }) => kind === 'draft') || returned?.includes('prepare_draft')) return 'compose'
  if (event.label_updates?.length || event.actions?.some(({ kind }) => kind === 'label') ||
    returned?.some((tool) => ['list_labels', 'suggest_label', 'change_labels'].includes(tool))) return 'organizer'
  return null
}

// Feet and furniture share the room's 250px grid. Each route starts just in
// front of the chair and stays in the aisle above the cart and floor parcels.
type Point = { x: number; y: number }
type Errand = Exclude<Station, 'assistant' | 'compose'>
const chair = { x: 102, y: 133 }
const step = { x: 109, y: 154 }
const aisle = { x: 128, y: 163 }
const corner = { x: 150, y: 152 }
const stridePixels = 5
const walkMsPerPixel = 22
const paths: Record<Errand, Point[]> = {
  inbox: [aisle, { x: 164, y: 147 }],
  organizer: [aisle, corner, { x: 124, y: 139 }],
  sent: [{ x: 121, y: 164 }],
  trash: [aisle, corner, { x: 201, y: 174 }],
}

// The same right-facing sprite strips can be mirrored for both left bearings.
export const strips = ['stand', 'walk', 'away', 'sit', 'write', 'shelf', 'post', 'toss', 'read'] as const
type Strip = typeof strips[number]
export type Pose = Point & { strip: Strip; frame: number; left: boolean }
type Clip = { duration: number; sample: (ms: number) => Pose }

export function seated(ms = 0): Pose {
  const beat = Math.floor(ms / 140) % 60
  let frame = beat % 16 >= 12 ? 2 : 0
  if (beat === 12 || beat === 53) frame = 1
  if (beat >= 34 && beat < 50) {
    frame = [3, 4, 5, 5, 5, 5, 4, 4, 4, 4, 5, 5, 5, 4, 4, 3][beat - 34]
  }
  return { ...chair, strip: 'sit', frame, left: true }
}

function hasLetter({ strip, frame }: Pose) {
  return strip === 'read' || (strip === 'post' && frame < 4) ||
    ((strip === 'walk' || strip === 'away' || strip === 'shelf') && frame >= 4)
}

// Plan from the last displayed pose so a new request can replace any trip,
// including the hop off the chair, without teleporting or queuing old work.
export function planVisit(start: Pose, station: Station | null) {
  const clips: Clip[] = []
  let position: Point = start
  let distance = 0

  function play(strip: Strip, frames: number[], interval: number, left = false) {
    const at = position
    clips.push({
      duration: frames.length * interval,
      sample: (ms) => ({ ...at, strip, frame: frames[Math.floor(ms / interval)], left }),
    })
  }

  function move(to: Point, carry: boolean, hop = false) {
    const from = position
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (!length) return
    const left = to.x < from.x
    const strip = to.y < from.y ? 'away' : 'walk'
    const duration = length * (hop ? 18 : walkMsPerPixel)
    const walked = distance
    clips.push({
      duration,
      sample(ms) {
        const progress = ms / duration
        const lift = hop ? Math.sin(progress * Math.PI) * length * 0.4 : 0
        const point = {
          x: Math.round(from.x + (to.x - from.x) * progress),
          y: Math.round(from.y + (to.y - from.y) * progress - lift),
        }
        if (hop && !left && !carry) return { ...point, strip: 'stand', frame: 7, left }
        const stride = Math.floor((walked + length * progress) / stridePixels) % 4
        return { ...point, strip, left, frame: stride + (carry ? 4 : 0) }
      },
    })
    position = to
    distance += length
  }

  const atDesk = start.strip === 'sit' || start.strip === 'write'
  const onStep = start.x <= step.x && start.y <= step.y
  let bringBack = hasLetter(start)
  if (station && station !== 'assistant' && station !== 'compose') {
    const path = paths[station]
    bringBack = station === 'inbox'
    const carrying = !bringBack
    if (onStep) {
      if (atDesk) play('sit', carrying ? [4, 3] : [0, 2], 100, true)
      move(step, carrying, true)
      for (const point of path) move(point, carrying)
    } else {
      // The destinations face one unobstructed aisle. Cut straight across it
      // when changing jobs instead of first heading back to the chair.
      if (station === 'organizer' && start.x < 121) move(aisle, carrying)
      move(path[path.length - 1], carrying)
    }

    switch (station) {
      case 'inbox':
        play('shelf', [0, 1, 2, 3, 3, 4, 4, 5, 6, 7], 115)
        play('read', [0, 3, 4, 5, 5, 6, 5, 7, 7, 3, 0], 125, true)
        break
      case 'organizer':
        play('shelf', [7, 6, 5, 4, 4, 3, 2, 1, 0], 135)
        break
      case 'sent':
        play('post', [0, 1, 2, 2, 3, 4, 5, 6, 7, 7], 120, true)
        break
      case 'trash':
        play('toss', [0, 0, 1, 2, 2, 3, 4, 5, 6, 7], 95)
        play('shelf', [0, 0], 130)
        break
    }

    if (station !== 'inbox') play('stand', [0, 3, 3, 0], 130, true)
    for (let i = path.length - 2; i >= 0; i--) move(path[i], bringBack)
    move(step, bringBack)
  } else if (!onStep) {
    if (start.x > corner.x) move(corner, bringBack)
    if (start.y < step.y || start.x > aisle.x) move(aisle, bringBack)
    move(step, bringBack)
  }

  move(chair, bringBack, true)
  if (bringBack && (!station || station === 'inbox')) play('sit', [3, 4, 5, 5, 4, 4, 3], 185, true)
  if (station === 'assistant') play('sit', [0, 6, 7, 6, 7, 6, 0], 140, true)
  if (station === 'compose') {
    play('write', [0, 1, 2, 3, 4, 2, 3, 4, 2, 3, 4, 5, 5, 6, 6, 5, 7], 145, true)
    play('sit', [3, 4, 5, 4, 3], 190, true)
  }

  return {
    duration: clips.reduce((total, clip) => total + clip.duration, 0),
    sample(ms: number): Pose {
      for (const clip of clips) {
        if (ms < clip.duration) return clip.sample(ms)
        ms -= clip.duration
      }
      return seated(ms)
    },
  }
}
