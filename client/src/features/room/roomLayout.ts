import type { MailFolder } from '../mail/types'
import moonlitRoom from './assets/furniture/room-decorated.png'
import { assistantModel } from './assistantModel'
import layout from './assets/furniture/layout.json'
import { roomSize } from './roomFurniture'
import type { stationPieces } from './roomFurniture'

export type Station = keyof typeof stationPieces
type Point = readonly [x: number, y: number]

const outlines = layout.liveStations
export const roomLayout = { image: moonlitRoom, pixelSize: roomSize, atlas: layout.atlas }

export const stations: Record<Station, { label: string, labelAnchor: Point }> = {
  inbox: { label: 'Inbox', labelAnchor: [190, 63] },
  compose: { label: 'Compose', labelAnchor: [69, 142] },
  organizer: { label: 'Organizer', labelAnchor: [133, 38] },
  sent: { label: 'Sent', labelAnchor: [99, 202] },
  trash: { label: 'Trash', labelAnchor: [216, 178] },
  assistant: { label: assistantModel.name, labelAnchor: [103, 85] },
}

const stationOrder: readonly Station[] = ['inbox', 'compose', 'assistant', 'organizer', 'sent', 'trash']

export function stationForFolder(folder: MailFolder): Station {
  return folder === 'starred' || folder === 'archive' || folder === 'label' ? 'organizer' : folder
}

export function pointPercent(coordinate: number) {
  return `${coordinate * 100 / roomSize}%`
}

// Hit targets are generated from the visible objects, including their props.
// Use the same contour for focus to keep outlines aligned at any zoom level.
export const hotspots = stationOrder.map(station => {
  const points = outlines[station].map(([x, y]) => `${pointPercent(x)} ${pointPercent(y)}`)
  return { station, clipPath: `polygon(${points.join(', ')})` }
})

export function drawStationOutline(
  canvas: HTMLCanvasElement,
  active: Station | null,
  hover: Station | null,
  focused: Station | null,
) {
  const context = canvas.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, canvas.width, canvas.height)
  const colors = new Map<Station, string>()
  if (active) colors.set(active, '#ffc55b')
  if (hover) colors.set(hover, '#ffd67f')
  if (focused) colors.set(focused, '#ffefc1')

  for (const [station, color] of colors) {
    context.fillStyle = color
    const points = outlines[station]
    points.forEach(([x, y], index) => {
      const [toX, toY] = points[(index + 1) % points.length]
      context.fillRect(Math.min(x, toX), Math.min(y, toY), Math.abs(toX - x) + 1, Math.abs(toY - y) + 1)
    })
  }
}
