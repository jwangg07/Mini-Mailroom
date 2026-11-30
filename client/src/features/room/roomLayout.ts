import moonlitRoom from './assets/moonlit-room.webp'

export type Station = 'inbox' | 'compose' | 'archive' | 'sent'
type Point = readonly [x: number, y: number]

type StationLayout = {
  label: string
  outline: readonly Point[]
  labelAnchor: Point
}

// Geometry is in source-art coordinates so a scene or sprite can be swapped
// independently of mailbox behavior.
export const roomLayout = {
  image: moonlitRoom,
  sourceSize: 1254,
  pixelSize: 250,
  silhouette: [[84, 374], [627, 81], [1168, 374], [1169, 850], [627, 1125], [84, 850]] as const,
}

export const stations: Record<Station, StationLayout> = {
  inbox: {
    label: 'Inbox',
    outline: [
      [735, 347], [790, 320], [794, 352], [945, 423], [975, 425],
      [985, 445], [1016, 459], [1064, 472], [1079, 459], [1136, 486],
      [1136, 733], [1104, 721], [1073, 737], [1063, 835], [735, 688],
    ],
    labelAnchor: [960, 840],
  },
  compose: {
    label: 'Compose',
    outline: [
      [300, 547], [313, 531], [313, 495], [372, 430], [423, 449],
      [425, 492], [444, 481], [451, 458], [482, 449], [483, 420],
      [494, 405], [513, 414], [511, 452], [536, 468], [536, 518],
      [554, 539], [554, 647], [501, 670], [441, 652], [435, 680],
      [344, 711], [303, 693],
    ],
    labelAnchor: [408, 703],
  },
  archive: {
    label: 'Archive',
    outline: [
      [602, 318], [649, 296], [649, 321], [699, 344], [735, 327],
      [761, 332], [735, 347], [735, 675], [720, 679], [603, 632],
    ],
    labelAnchor: [669, 658],
  },
  sent: {
    label: 'Sent',
    outline: [
      [404, 843], [437, 808], [458, 794], [459, 773], [480, 761],
      [542, 791], [544, 814], [566, 822], [570, 935], [542, 960],
      [521, 960], [511, 983], [484, 984], [472, 960], [441, 946],
      [427, 961], [406, 955], [402, 930],
    ],
    labelAnchor: [477, 992],
  },
}

export const stationOrder: readonly Station[] = ['inbox', 'compose', 'archive', 'sent']

export function pointPercent(coordinate: number) {
  return `${coordinate * 100 / roomLayout.sourceSize}%`
}

export function scenePolygon(points: readonly Point[]) {
  return `polygon(${points
    .map(([x, y]) => `${pointPercent(x)} ${pointPercent(y)}`)
    .join(', ')})`
}

export function drawStationOutline(
  canvas: HTMLCanvasElement,
  active: Station | null,
  hover: Station | null,
  focused: Station | null,
) {
  const context = canvas.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, canvas.width, canvas.height)
  const scale = roomLayout.pixelSize / roomLayout.sourceSize
  const outlines = new Map<Station, string>()
  if (active) outlines.set(active, '#ffc55b')
  if (hover) outlines.set(hover, '#ffd67f')
  if (focused) outlines.set(focused, '#ffefc1')

  // Rasterize to the room's pixel grid without canvas stroke antialiasing.
  for (const [station, color] of outlines) {
    context.fillStyle = color
    const points = stations[station].outline
    points.forEach(([x, y], index) => {
      const [toX, toY] = points[(index + 1) % points.length]
      const [startX, startY, endX, endY] = [x, y, toX, toY].map((value) =>
        Math.round(value * scale),
      )
      const steps = Math.max(Math.abs(endX - startX), Math.abs(endY - startY)) || 1
      for (let step = 0; step <= steps; step += 1) {
        const px = Math.round(startX + (endX - startX) * step / steps)
        const py = Math.round(startY + (endY - startY) * step / steps)
        context.fillRect(px, py, 1, 1)
      }
    })
  }
}
