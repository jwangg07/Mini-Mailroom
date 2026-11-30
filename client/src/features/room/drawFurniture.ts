import { roomColors } from './roomAppearance'
import type { RoomAppearance } from './roomAppearance'
import { furnitureIds } from './roomFurniture'
import type { FurnitureId } from './roomFurniture'

type Pixels = Uint8ClampedArray
type PixelLoader = (url: string) => Promise<Pixels>
type Layer = { path: string, furniture?: FurnitureId }

const assets = import.meta.glob<string>('./assets/furniture/**/*.png', {
  eager: true, import: 'default', query: '?url',
})

const layers: readonly Layer[] = [
  { path: 'scene-props/mail-carrier' },
  { path: 'scene-props/floor-parcels' },
  ...furnitureIds.map((id) => ({ path: `sprites/${id}`, furniture: id })),
  { path: 'decor/mail-shelf-plant' },
  { path: 'decor/wall-plant' },
]

export function loadFurnitureAsset(loadPixels: PixelLoader, path: string) {
  return loadPixels(assets[`./assets/furniture/${path}.png`])
}

export function loadFurnitureLayers(loadPixels: PixelLoader, colors: RoomAppearance['furnitureColors']) {
  return Promise.all(layers.map(async ({ path, furniture }) => {
    const color = furniture ? roomColors[colors[furniture] ?? 'original'].rgb : null
    const [sprite, tint] = await Promise.all([
      loadFurnitureAsset(loadPixels, path),
      color && loadFurnitureAsset(loadPixels, `tints/${furniture}`),
    ])
    return { sprite, tint, color }
  }))
}

export function paintFurniture(pixels: Pixels, furniture: Awaited<ReturnType<typeof loadFurnitureLayers>>) {
  for (const { sprite, tint, color } of furniture) {
    for (let index = 0; index < sprite.length; index += 4) {
      // The exported sprites use binary alpha. Tint coverage excludes the
      // original outlines, hardware, and props.
      if (!sprite[index + 3]) continue
      const coverage = tint ? tint[index + 3] / 255 : 0
      const tone = tint ? tint[index] / 160 : 0
      for (let channel = 0; channel < 3; channel += 1) {
        const painted = color ? Math.min(255, tone * color[channel]) : 0
        pixels[index + channel] = sprite[index + channel] * (1 - coverage) + painted * coverage
      }
    }
  }
}
