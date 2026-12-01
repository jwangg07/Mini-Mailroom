import { roomColors } from './roomAppearance'
import type { RoomAppearance } from './roomAppearance'
import type { FurnitureId } from './roomFurniture'

type Pixels = Uint8ClampedArray
type PixelLoader = (url: string) => Promise<Pixels>
type Color = readonly [number, number, number]
type Layer = { path: string, furniture?: FurnitureId }

const assets = import.meta.glob<string>('./assets/furniture/**/*.png', {
  eager: true, import: 'default', query: '?url',
})

// Draw each set of props just after its supporting piece, before the next foreground piece.
const layout: readonly [FurnitureId, readonly string[]][] = [
  ['wall-shelf', ['wall-plant']],
  ['filing-cabinet', ['filing-cabinet-parcels']],
  ['mail-shelf', ['mail-shelf-parcels', 'mail-shelf-plant']],
  ['compose-desk', ['desk-lamp', 'desk-tray']],
  ['assistant-chair', ['seated-assistant']],
  ['parcel-shelf', ['parcel-shelf-parcels']],
  ['trash-can', ['bin-litter']],
  ['outgoing-cart', ['mail-carrier', 'floor-parcels']],
]
const layers: Layer[] = layout.flatMap(([id, decor]) => [
  { path: `sprites/${id}`, furniture: id },
  ...decor.map((name) => ({ path: `decor/${name}` })),
])

export function loadFurnitureAsset(loadPixels: PixelLoader, path: string) {
  const url = assets[`./assets/furniture/${path}.png`]
  if (!url) throw new Error(`Unknown room artwork: ${path}`)
  return loadPixels(url)
}

export function loadFurnitureLayers(loadPixels: PixelLoader, colors: RoomAppearance['furnitureColors']) {
  return Promise.all(layers.map(async ({ path, furniture }) => {
    const load = (name: string) => loadFurnitureAsset(loadPixels, name)
    const color = furniture ? roomColors[colors[furniture] ?? 'original'].rgb : null
    const [sprite, tint, lamp, window] = await Promise.all([
      load(path),
      color && load(`tints/${furniture}`),
      furniture && load(`lighting/${furniture}-lamp`),
      furniture && load(`lighting/${furniture}-window`),
    ])
    return { sprite, tint, color, lamp, window }
  }))
}

export function lightChannel(value: number, hue: number, strength: number) {
  return Math.round(value + (255 - value) * hue * strength / 255)
}

export function paintFurniture(
  pixels: Pixels,
  furniture: Awaited<ReturnType<typeof loadFurnitureLayers>>,
  lampColor: Color,
  windowColor: Color,
) {
  for (const { sprite, tint, color, lamp, window } of furniture) {
    for (let index = 0; index < sprite.length; index += 4) {
      const opacity = sprite[index + 3] / 255
      if (!opacity) continue
      const lampStrength = lamp ? lamp[index + 3] / 255 * 0.7 : 0
      const windowStrength = window ? window[index + 3] / 255 * 0.32 : 0
      for (let channel = 0; channel < 3; channel += 1) {
        // The tint map covers paint only. The source image supplies the ink, fixtures, and mail.
        const paint = color && tint?.[index + 3] === 255
          ? Math.min(255, Math.round(color[channel] * tint[index] / 160))
          : sprite[index + channel]
        const warm = lightChannel(paint, lampColor[channel], lampStrength)
        const lit = lightChannel(warm, windowColor[channel], windowStrength)
        pixels[index + channel] = Math.round(lit * opacity + pixels[index + channel] * (1 - opacity))
      }
    }
  }
}
