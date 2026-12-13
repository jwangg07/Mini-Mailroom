import { colorRgb } from './roomAppearance.ts'
import type { Color, RoomAppearance } from './roomAppearance.ts'
import { pieceIds, pieces, surfaces } from './roomFurniture.ts'
import type { PieceId } from './roomFurniture.ts'
import { cherry, glazing, oak, olive, panel, plaster } from './roomPalette.ts'

type Pixels = Uint8ClampedArray | Uint8Array

export type RoomLayers = {
  color: Pixels
  material: Pixels
  light: Pixels
}

type PieceSheet = {
  width: number
  height: number
  frames: Record<PieceId, { offset: number, width: number, height: number }>
}

// An individual piece has the same three channels as the room, including
// areas normally covered by other furniture and characters.
export function pieceLayers(sheet: Pixels, atlas: PieceSheet, id: PieceId): RoomLayers {
  const { width, height, offset } = atlas.frames[id]
  function copyStrip(strip: number) {
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) {
      const start = ((strip * atlas.height + y) * atlas.width + offset) * 4
      data.set(sheet.subarray(start, start + width * 4), y * width * 4)
    }
    return data
  }
  return { color: copyStrip(0), material: copyStrip(1), light: copyStrip(2) }
}

export function finishNames(appearance: RoomAppearance) {
  const { wallFinish, floorFinish, trimFinish, frameFinish, windowView } = appearance
  return {
    wall: wallFinish,
    floor: floorFinish,
    trim: trimFinish === 'original' ? 'original' : `trim-${trimFinish}`,
    frame: frameFinish === 'original' ? 'original' : `frame-${frameFinish}`,
    sky: windowView,
  }
}

export type Finishes = Partial<Record<keyof ReturnType<typeof finishNames>, Pixels>>

// A swatch is the midtone of the material. A straight RGB multiplier would
// clip light paint to white and erase all detail in black paint. Give both
// extremes some headroom and keep the ink and reflected light warm.
function paintRamp(color: Color) {
  const shades = new Uint8ClampedArray(256 * 3)
  const ink = [14, 8, 23]
  // Base the shadow lift on brightness. Using the strongest channel would
  // make some dark blues look dimmer than black as saturation increases.
  const brightness = color[0] * 0.35 + color[1] * 0.53 + color[2] * 0.12
  const bounce = 28 * Math.max(0, 1 - brightness / 115) ** 1.5
  const highlight = [255, 248, 220]
  for (let c = 0; c < 3; c++) {
    const mid = 17 + 0.85 * color[c] + bounce
    for (let i = 0; i < 256; i++) {
      const t = (i - 150) / 105
      shades[3 * i + c] = i <= 150
        ? ink[c] + (mid - ink[c]) * (i / 150) ** 1.18
        : mid + (Math.max(mid, highlight[c]) - mid) * t * (0.5 + 0.5 * t)
    }
  }
  return shades
}

const originalRamps: Record<number, Uint8ClampedArray> = {
  [surfaces.wall]: new Uint8ClampedArray(plaster.flat()),
  [surfaces.floor]: new Uint8ClampedArray(oak.flat()),
  [surfaces.floorEdge]: new Uint8ClampedArray(oak.flat()),
  [surfaces.roofTrim]: new Uint8ClampedArray(cherry.flat()),
  [surfaces.baseboards]: new Uint8ClampedArray(panel.flat()),
  [surfaces.windowFrame]: new Uint8ClampedArray(olive.flat()),
  [surfaces.windowBars]: new Uint8ClampedArray(glazing.flat()),
}

// This same compositor runs at export time and in the browser. The material
// map holds paint ID, tone, and selection ID. Light stores lamp, window, and
// occlusion. No RGB threshold or neighbouring pixel decides paint ownership.
export function paintRoom(
  { color, material, light }: RoomLayers,
  appearance: RoomAppearance,
  textures: Finishes = {},
) {
  const paint: Record<number, { ramp: Uint8ClampedArray, texture?: Pixels }> = {}
  function set(id: number, rgb: Color | null, texture?: Pixels) {
    if (rgb) paint[id] = { ramp: paintRamp(rgb), texture }
    else if (texture) paint[id] = { ramp: originalRamps[id], texture }
  }
  set(surfaces.wall, colorRgb(appearance.wallColor), textures.wall)
  for (const id of [surfaces.floor, surfaces.floorEdge]) {
    set(id, colorRgb(appearance.floorColor), textures.floor)
  }
  const trim = colorRgb(appearance.accentColor)
  set(surfaces.roofTrim, trim, textures.trim)
  set(surfaces.baseboards, trim, textures.trim)
  set(surfaces.windowFrame, trim, textures.frame)
  set(surfaces.windowBars, trim, textures.frame)
  for (const piece of pieces) set(pieceIds[piece], colorRgb(appearance.furnitureColors[piece] ?? 'original'))

  const day = appearance.windowView === 'daylight'
  const night = appearance.windowView === 'moonlit'
  const ambient = day ? [1.02, 1.02, 1] : night ? [0.78, 0.81, 0.99] : [1, 1, 1]
  const beam = day ? [255, 226, 154] : night ? [99, 125, 255] : [73, 104, 239]
  const spill = day ? [1, 0.87, 0.62] : [0.24, 0.44, 1]
  const warmth = [1, 0.54, 0.035]
  const shade = [36, 13, 37]
  const pixels = new Uint8ClampedArray(color)
  for (let p = 0; p < pixels.length; p += 4) {
    if (!color[p + 3]) continue
    const id = material[p]
    if (id === surfaces.windowPanes) {
      if (textures.sky) {
        for (let c = 0; c < 3; c++) pixels[p + c] = textures.sky[p + c]
      }
      continue
    }
    const finish = paint[id]
    if (finish) {
      const tone = finish.texture?.[p] ?? material[p + 1]
      for (let c = 0; c < 3; c++) pixels[p + c] = finish.ramp[3 * tone + c]
    }
    const brightness = (pixels[p] * 0.35 + pixels[p + 1] * 0.53 + pixels[p + 2] * 0.12) / 255
    const reflectance = 0.25 + 0.95 * brightness
    const lamp = light[p] / 255 * (day ? 0.58 : night ? 1.2 : 1)
    const window = light[p + 1] / 255
    const shadow = light[p + 2] / 255 * (day ? 0.71 : 0.86)
    const sky = (day ? 0.105 : 0) + (id === surfaces.floor ? 0 : window * (day ? 0.45 : 0.12))
    for (let c = 0; c < 3; c++) {
      let v = pixels[p + c] * ambient[c]
      v += (255 - v) * sky * spill[c] * reflectance
      if (id === surfaces.floor) {
        const cast = Math.min(255, beam[c] * (0.51 + 1.1 * brightness))
        v += (cast - v) * window * (day ? 0.67 : 0.91)
      }
      v += (255 - v) * warmth[c] * Math.min(1, lamp * reflectance * 1.48)
      if (c === 2) v *= 1 - lamp * 0.34
      if (night && brightness > 0.55) v += (pixels[p + c] - v) * (brightness - 0.55) * 1.35
      pixels[p + c] = v + (Math.min(v, shade[c]) - v) * shadow
    }
  }
  return pixels
}
