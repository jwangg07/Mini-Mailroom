import { lightChannel, loadFurnitureAsset, loadFurnitureLayers, paintFurniture } from './drawFurniture'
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
// The map identifies the room material in red and its ambient shading in green.
// Projected light and contact shadows come from separate masks.
const surfaces = {
  wall: 32,
  floor: 64,
  floorEdge: 96,
  roofTrim: 128,
  baseboards: 160,
  windowFrame: 192,
  windowPanes: 224,
}
const nightFloorLight: Color = [65, 96, 236]
const nightFurnitureLight: Color = [138, 183, 255]
const dayLight: Color = [255, 224, 161]
const lampLight: Color = [255, 194, 115]
const wallLampLight: Color = [255, 195, 104]
const shadowColor: Color = [59, 27, 44]

async function readPixels(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  if (image.naturalWidth !== size || image.naturalHeight !== size) {
    throw new Error(`Room layers must be ${size} × ${size} pixels`)
  }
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
  const loadFurniture = (name: string) => loadFurnitureAsset(loadPixels, name)
  const [base, furniture, map, lamp, window, shadows, carrierShadow, parcelShadow,
    wallTexture, floorTexture, trimTexture, frameTexture, sky] = await Promise.all([
    loadLayer('room-base'),
    loadFurnitureLayers(loadPixels, appearance.furnitureColors),
    loadLayer('surface-map'),
    loadLayer('lamp-walls'),
    loadLayer('window-floor'),
    loadFurniture('floor-shadows'),
    loadFurniture('decor/shadows/mail-carrier'),
    loadFurniture('decor/shadows/floor-parcels'),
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

  const daylight = appearance.windowView === 'daylight'
  const floorLight = daylight ? dayLight : nightFloorLight
  const pixels = new Uint8ClampedArray(base)
  for (let index = 0; index < pixels.length; index += 4) {
    const surface = map[index]
    if (surface === surfaces.windowPanes && sky?.[index + 3]) {
      pixels.set(sky.subarray(index, index + 3), index)
      continue
    }
    const material = materials[surface]
    if (!material) continue
    const isFloor = surface === surfaces.floor || surface === surfaces.floorEdge
    const luminance = base[index] * 0.45 + base[index + 1] * 0.4 + base[index + 2] * 0.15
    const shading = map[index + 1] / neutral
    const brightness = material.texture
      ? (material.texture[index + 3] ? material.texture[index] / neutral : 1) * shading
      : luminance / material.originalBrightness

    for (let channel = 0; channel < 3; channel += 1) {
      if (!material.original) {
        pixels[index + channel] = Math.min(255, Math.round(material.color[channel] * brightness))
      }
    }

    if (isFloor) {
      const windowStrength = window[index + 3] / 255 * (daylight ? 0.62 : 1)
      const paintedLuminance = pixels[index] * 0.3 + pixels[index + 1] * 0.6 + pixels[index + 2] * 0.1
      const reflectance = 0.61 + paintedLuminance / 256
      const shadowStrength = Math.round(Math.max(
        shadows[index + 3], carrierShadow[index + 3], parcelShadow[index + 3],
      ) * 0.76) / 255
      for (let channel = 0; channel < 3; channel += 1) {
        const cast = Math.min(255, floorLight[channel] * reflectance)
        const lit = Math.round(pixels[index + channel] * (1 - windowStrength) + cast * windowStrength)
        pixels[index + channel] = Math.round(lit * (1 - shadowStrength) + shadowColor[channel] * shadowStrength)
      }
    } else if (surface !== surfaces.windowFrame) {
      const lampStrength = lamp[index + 3] / 255 * 0.45
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[index + channel] = lightChannel(pixels[index + channel], wallLampLight[channel], lampStrength)
      }
    }
  }
  paintFurniture(pixels, furniture, lampLight, daylight ? dayLight : nightFurnitureLight)
  return new ImageData(pixels, size, size)
}
