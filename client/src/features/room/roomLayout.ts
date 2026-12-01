import moonlitRoom from './assets/furniture/room-decorated.png'

export type Station = 'inbox' | 'compose' | 'organizer' | 'sent' | 'trash' | 'assistant'
type Point = readonly [x: number, y: number]

type StationLayout = {
  label: string
  outline: readonly Point[]
  labelAnchor: Point
}

// Furniture art and interaction geometry use the same 250 × 250 room grid.
export const roomLayout = {
  image: moonlitRoom,
  pixelSize: 250,
  silhouette: [[18, 75], [125, 17], [232, 75], [232, 169], [125, 223], [18, 169]] as const,
}

export const stations: Record<Station, StationLayout> = {
  inbox: {
    label: 'Inbox',
    outline: [
      [145, 68], [157, 62], [158, 58], [171, 52], [185, 60], [187, 76],
      [194, 71], [217, 77], [218, 92], [228, 97], [228, 145],
      [215, 146], [213, 167], [145, 133],
    ],
    labelAnchor: [189, 158],
  },
  compose: {
    label: 'Compose',
    outline: [
      [61, 111], [71, 107], [72, 100], [81, 89], [93, 93], [95, 98],
      [110, 104], [109, 113], [106, 137], [100, 139], [98, 123],
      [88, 126], [87, 145], [76, 152], [61, 145],
    ],
    labelAnchor: [61, 150],
  },
  organizer: {
    label: 'Organizer',
    outline: [
      [119, 59], [129, 54], [129, 49], [136, 43], [146, 44],
      [152, 52], [152, 62], [146, 66], [145, 133], [119, 120],
    ],
    labelAnchor: [132, 127],
  },
  sent: {
    label: 'Sent',
    outline: [
      [81, 169], [89, 163], [92, 153], [96, 152], [109, 158],
      [109, 165], [113, 168], [113, 191], [103, 193], [101, 197],
      [95, 197], [94, 190], [81, 190],
    ],
    labelAnchor: [95, 198],
  },
  trash: {
    label: 'Trash',
    outline: [
      [213, 150], [219, 147], [225, 147], [230, 150],
      [230, 156], [228, 168], [223, 171], [217, 170], [214, 167],
    ],
    labelAnchor: [222, 183],
  },
  assistant: {
    label: 'Assistant',
    outline: [
      [101, 94], [108, 94], [109, 100], [108, 105], [114, 107],
      [114, 115], [119, 113], [119, 125], [117, 147], [107, 151],
      [99, 148], [94, 142], [94, 127], [88, 124], [85, 120],
      [89, 115], [96, 116], [94, 112], [96, 105], [102, 102],
    ],
    labelAnchor: [105, 93],
  },
}

export const stationOrder: readonly Station[] = ['inbox', 'compose', 'assistant', 'organizer', 'sent', 'trash']

export function pointPercent(coordinate: number) {
  return `${coordinate * 100 / roomLayout.pixelSize}%`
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
      const steps = Math.max(Math.abs(toX - x), Math.abs(toY - y)) || 1
      for (let step = 0; step <= steps; step += 1) {
        const px = Math.round(x + (toX - x) * step / steps)
        const py = Math.round(y + (toY - y) * step / steps)
        context.fillRect(px, py, 1, 1)
      }
    })
  }
}
