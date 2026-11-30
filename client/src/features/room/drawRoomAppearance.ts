import { loadFurnitureAsset, loadFurnitureLayers, paintFurniture } from './drawFurniture'
import { roomColors } from './roomAppearance'
import type { RoomAppearance } from './roomAppearance'
import { roomLayout } from './roomLayout'

type Color = readonly [number, number, number]
type Pixels = Uint8ClampedArray
type Material = {
  color: Color
  texture?: Pixels
  originalBrightness: number
  original: boolean
}

const assets = import.meta.glob<string>('./assets/appearance/*.png', {
  eager: true, import: 'default', query: '?url',
})
const artwork = new Map<string, Promise<Pixels>>()
const size = roomLayout.pixelSize
const neutral = 160
// Red identifies the room material, green stores its shading, and blue stores
// the lamp or window light. Furniture contact shadows use a separate mask.
const surfaces = {
  wall: 32,
  floor: 64,
  floorEdge: 96,
  roofTrim: 128,
  baseboards: 160,
  windowFrame: 192,
  windowPanes: 224,
}
const nightLight: Color = [80, 88, 205]
const dayLight: Color = [255, 224, 161]
const lampLight: Color = [255, 188, 99]

async function readPixels(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Room preview needs a 2D canvas')
  context.drawImage(image, 0, 0)
  return context.getImageData(0, 0, size, size).data
}

function loadPixels(url: string) {
  const cached = artwork.get(url)
  if (cached) return cached
  const promise = readPixels(url).catch((error) => {
    artwork.delete(url)
    throw error
  })
  artwork.set(url, promise)
  return promise
}

function loadLayer(finish: string, prefix = '') {
  return loadPixels(assets[`./assets/appearance/${prefix}${finish}.png`])
}

function loadFinish(finish: string, prefix = '') {
  return finish === 'original' ? undefined : loadLayer(finish, prefix)
}

export async function renderRoomAppearance(appearance: RoomAppearance) {
  const [base, shadows, furniture, map, wallTexture, floorTexture, trimTexture, frameTexture, sky] = await Promise.all([
    loadFurnitureAsset(loadPixels, 'room-base'),
    loadFurnitureAsset(loadPixels, 'floor-shadows'),
    loadFurnitureLayers(loadPixels, appearance.furnitureColors),
    loadLayer('surface-map'),
    loadFinish(appearance.wallFinish),
    loadFinish(appearance.floorFinish),
    loadFinish(appearance.trimFinish, 'trim-'),
    loadFinish(appearance.frameFinish, 'frame-'),
    loadFinish(appearance.windowView),
  ])

  const wallColor = roomColors[appearance.wallColor].rgb
  const floorColor = roomColors[appearance.floorColor].rgb
  const accent = roomColors[appearance.accentColor].rgb
  const materials: Record<number, Material> = {
    [surfaces.wall]: {
      color: wallColor ?? [177, 114, 118], texture: wallTexture,
      originalBrightness: 135, original: !wallColor && !wallTexture,
    },
    [surfaces.floor]: {
      color: floorColor ?? [174, 86, 52], texture: floorTexture,
      originalBrightness: 112, original: !floorColor && !floorTexture,
    },
    [surfaces.floorEdge]: {
      color: floorColor ?? [174, 86, 52], texture: floorTexture,
      originalBrightness: 112, original: !floorColor && !floorTexture,
    },
    [surfaces.roofTrim]: {
      color: accent ?? [157, 77, 42], texture: trimTexture,
      originalBrightness: 122, original: !accent && !trimTexture,
    },
    [surfaces.baseboards]: {
      color: accent ?? [85, 104, 55], texture: trimTexture,
      originalBrightness: 77, original: !accent && !trimTexture,
    },
    [surfaces.windowFrame]: {
      color: accent ?? [94, 107, 55], texture: frameTexture,
      originalBrightness: 76, original: !accent && !frameTexture,
    },
  }

  const pixels = new Uint8ClampedArray(base)
  for (let index = 0; index < pixels.length; index += 4) {
    const surface = map[index]
    if (surface === surfaces.windowPanes && sky) {
      pixels.set(sky.subarray(index, index + 3), index)
      continue
    }
    const material = materials[surface]
    if (!material) continue
    const transmission = surface === surfaces.floor ? 1 - shadows[index + 3] / 255 : 1
    const light = map[index + 2] / 255
    const windowSpill = surface === surfaces.floor && light > 0
    if (material.original && !(windowSpill && sky)) {
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[index + channel] *= transmission
      }
      continue
    }

    const luminance = base[index] * 0.45 + base[index + 1] * 0.4 + base[index + 2] * 0.15
    const shading = map[index + 1] / neutral
    const brightness = material.texture
      ? material.texture[index] / neutral * (shading || 1)
      : windowSpill ? shading : luminance / material.originalBrightness
    const illumination = windowSpill
      ? (appearance.windowView === 'daylight' ? dayLight : nightLight)
      : lampLight
    const opacity = windowSpill && appearance.windowView === 'daylight' ? light * 0.62 : light

    for (let channel = 0; channel < 3; channel += 1) {
      const painted = Math.min(255, material.color[channel] * brightness)
      pixels[index + channel] = (painted * (1 - opacity) + illumination[channel] * opacity) * transmission
    }
  }
  paintFurniture(pixels, furniture)
  return new ImageData(pixels, size, size)
}
