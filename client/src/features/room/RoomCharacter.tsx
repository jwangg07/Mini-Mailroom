import { useEffect, useRef } from 'react'
import chairMask from './assets/furniture/sprites/assistant-chair.png'
import { assistantModel as model } from './assistantModel'
import { planVisit, seated, strips } from './assistantMotion'
import type { Pose } from './assistantMotion'
import { pointPercent } from './roomLayout'
import type { Station } from './roomLayout'

const idleRounds = ['inbox', 'organizer', 'inbox', 'compose'] as const
const restInterval = 26_000

type Art = { sprite: HTMLImageElement; chair: HTMLImageElement }

function paint(actor: HTMLSpanElement, context: CanvasRenderingContext2D, art: Art, pose: Pose) {
  const { width, height, anchorX, anchorY } = model
  const { x, y, strip, frame, left } = pose
  actor.style.left = pointPercent(x - anchorX)
  actor.style.top = pointPercent(y - anchorY)
  actor.dataset.pose = strip
  context.clearRect(0, 0, width, height)
  context.save()
  context.translate(anchorX, anchorY)
  const behindChair = x >= 120 && x <= 141 && y < 146
  if (y >= 151 || x >= 120) {
    context.fillStyle = '#3f172875'
    context.fillRect(-9, -3, 18, 4)
    context.fillRect(-6, -4, 12, 1)
    context.fillRect(-6, 1, 12, 1)
  }
  if (left) context.scale(-1, 1)
  context.drawImage(art.sprite, frame * width, strips.indexOf(strip) * height, width, height,
    -anchorX, -anchorY, width, height)
  context.restore()

  // Reveal the actual painted chair underneath. Its backrest covers the
  // seated body, and the whole chair is in front of the filing cabinet.
  if (art.chair.naturalWidth && (strip === 'sit' || strip === 'write' || behindChair)) {
    const h = behindChair ? 39 : 19
    context.save()
    context.globalCompositeOperation = 'destination-out'
    context.drawImage(art.chair, 104, 112, 15, h, anchorX + 104 - x, anchorY + 112 - y, 15, h)
    context.restore()
  }
}

export default function RoomCharacter({ task, sheet }: { sheet: string; task: { station: Station } | null }) {
  const actor = useRef<HTMLSpanElement>(null)
  const last = useRef(seated())
  const round = useRef(0)
  const images = useRef<Art | null>(null)

  useEffect(() => {
    const element = actor.current
    const context = element?.querySelector('canvas')?.getContext('2d')
    if (!element || !context) return
    images.current ??= { sprite: new Image(), chair: new Image() }
    const art = images.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visit = planVisit(last.current, task?.station ?? null)
    let elapsed = 0
    let previous = 0
    let frame = 0
    let timer = 0
    let nextRound = visit.duration + (round.current || visit.duration ? restInterval : 4200)

    function stop() {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      previous = 0
    }

    const tick = (now: number) => {
      if (previous) elapsed += now - previous
      previous = now
      // An occasional visual mail run. This never calls the mailbox API.
      if (!task && elapsed >= nextRound) {
        visit = planVisit(last.current, idleRounds[round.current % idleRounds.length])
        round.current++
        elapsed = 0
        nextRound = visit.duration + restInterval
      }
      const pose = visit.sample(elapsed)
      const old = last.current
      if (old.x !== pose.x || old.y !== pose.y || old.strip !== pose.strip ||
        old.frame !== pose.frame || old.left !== pose.left) {
        paint(element, context, art, pose)
        last.current = pose
      }
      if (elapsed < visit.duration) frame = window.requestAnimationFrame(tick)
      else timer = window.setTimeout(() => { frame = window.requestAnimationFrame(tick) }, 120)
    }

    const resume = () => {
      stop()
      if (!art.sprite.naturalWidth || document.hidden) return
      if (reduced.matches) {
        last.current = seated()
        visit = planVisit(last.current, null)
        elapsed = 0
      }
      paint(element, context, art, last.current)
      if (!reduced.matches) frame = window.requestAnimationFrame(tick)
    }

    art.chair.onload = resume
    art.sprite.onload = resume
    if (!art.chair.src) art.chair.src = chairMask
    if (art.sprite.getAttribute('src') !== sheet) art.sprite.src = sheet
    resume()
    reduced.addEventListener('change', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      stop()
      art.chair.onload = null
      art.sprite.onload = null
      reduced.removeEventListener('change', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [task, sheet])

  return (
    <span
      aria-hidden="true"
      className="room-character"
      ref={actor}
      style={{ width: pointPercent(model.width), height: pointPercent(model.height) }}
    >
      <canvas width={model.width} height={model.height} />
    </span>
  )
}
