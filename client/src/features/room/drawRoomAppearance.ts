import liveColor from './assets/furniture/live-color.png'
import liveLight from './assets/furniture/live-light.png'
import liveMaterial from './assets/furniture/live-material.png'
import colorUrl from './assets/furniture/scene-color.png'
import lightUrl from './assets/furniture/scene-light.png'
import materialUrl from './assets/furniture/scene-material.png'
import pieceUrl from './assets/furniture/pieces.png'
import { finishNames, paintRoom, pieceLayers } from './drawFurniture'
import type { Finishes, RoomLayers } from './drawFurniture'
import type { RoomAppearance } from './roomAppearance'
import type { PieceId } from './roomFurniture'
import { roomLayout } from './roomLayout'

type Pixels = Uint8ClampedArray
const size = roomLayout.pixelSize
const assets = import.meta.glob<string>([
  './assets/appearance/*.png', '!./assets/appearance/room-base.png',
  '!./assets/appearance/surface-map.png', '!./assets/appearance/window-floor.png',
  '!./assets/appearance/lamp-walls.png',
], { eager: true, import: 'default', query: '?url' })
const artwork = new Map<string, Promise<Pixels>>()

async function readPixels(url: string, width: number, height: number) {
  const image = new Image()
  image.src = url
  await image.decode()
  if (image.naturalWidth !== width || image.naturalHeight !== height) {
    throw new Error(`Room layer must be ${width} × ${height} pixels`)
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Room preview needs a 2D canvas')
  context.drawImage(image, 0, 0)
  return context.getImageData(0, 0, width, height).data
}

function loadPixels(url: string, width = size, height = size) {
  if (!url) throw new Error('Missing room artwork')
  const cached = artwork.get(url)
  if (cached) return cached
  const promise = readPixels(url, width, height).catch((error) => {
    artwork.delete(url)
    throw error
  })
  artwork.set(url, promise)
  return promise
}

export function loadSelectionMap() {
  return loadPixels(materialUrl)
}

async function loadFinishes(appearance: RoomAppearance) {
  const names = finishNames(appearance)
  const textures: Finishes = {}
  await Promise.all((Object.keys(names) as (keyof Finishes)[]).map(async (key) => {
    const name = names[key]
    if (name !== 'original') textures[key] = await loadPixels(assets[`./assets/appearance/${name}.png`])
  }))
  return textures
}

export async function renderRoomAppearance(appearance: RoomAppearance, live = false) {
  const [color, material, light, textures] = await Promise.all([
    loadPixels(live ? liveColor : colorUrl), loadPixels(live ? liveMaterial : materialUrl),
    loadPixels(live ? liveLight : lightUrl), loadFinishes(appearance),
  ])
  const pixels = paintRoom({ color, material, light }, appearance, textures)
  return new ImageData(pixels, size, size)
}

// Reuse the frame when saving a PNG or opening the room in Strict Mode.
const stillFrames = new WeakMap<RoomAppearance, Promise<ImageData>>()
const liveFrames = new WeakMap<RoomAppearance, Promise<ImageData>>()

export function roomFrame(appearance: RoomAppearance, live = false) {
  const frames = live ? liveFrames : stillFrames
  const cached = frames.get(appearance)
  if (cached) return cached
  const frame = renderRoomAppearance(appearance, live).catch(error => {
    frames.delete(appearance)
    throw error
  })
  frames.set(appearance, frame)
  return frame
}

const sprites = new Map<PieceId, RoomLayers>()

export async function pieceFrame(appearance: RoomAppearance, id: PieceId) {
  const { atlas } = roomLayout
  const { width, height } = atlas.frames[id]
  let layers = sprites.get(id)
  if (!layers) {
    const sheet = await loadPixels(pieceUrl, atlas.width, 3 * atlas.height)
    layers = pieceLayers(sheet, atlas, id)
    sprites.set(id, layers)
  }
  return new ImageData(paintRoom(layers, appearance), width, height)
}

export async function downloadRoom(appearance: RoomAppearance, id?: PieceId) {
  const frame = await (id ? pieceFrame(appearance, id) : roomFrame(appearance))
  const source = document.createElement('canvas')
  source.width = frame.width
  source.height = frame.height
  const output = document.createElement('canvas')
  output.width = frame.width * 4
  output.height = frame.height * 4
  const input = source.getContext('2d')
  const context = output.getContext('2d')
  if (!input || !context) throw new Error('Room export needs a 2D canvas')
  input.putImageData(frame, 0, 0)
  context.imageSmoothingEnabled = false
  context.drawImage(source, 0, 0, output.width, output.height)
  const link = document.createElement('a')
  link.href = output.toDataURL('image/png')
  link.download = `${id ?? 'mini-mailroom'}-${appearance.windowView}.png`
  link.click()
}
