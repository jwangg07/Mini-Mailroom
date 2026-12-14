import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PNG } from 'pngjs'
import { paintRoom } from '../../src/features/room/drawFurniture.ts'
import { defaultAppearance } from '../../src/features/room/roomAppearance.ts'
import { pieceIds, surfaces } from '../../src/features/room/roomFurniture.ts'
import { assemble, composite, props } from './scene.mjs'
import { stationOutlines } from './outlines.mjs'
import { blank, grid, pieces, size } from './pixels.mjs'
import { lightScene } from './lighting.mjs'

export const assets = fileURLToPath(new URL('../../src/features/room/assets/', import.meta.url))

function bounds(image) {
  let left = size, top = size, right = -1, bottom = -1
  for (let i = 0; i < size * size; i++) {
    if (!image.data[4 * i + 3]) continue
    const x = i % size
    const y = Math.floor(i / size)
    left = Math.min(x, left)
    right = Math.max(x, right)
    top = Math.min(y, top)
    bottom = Math.max(y, bottom)
  }
  if (right < 0) throw new Error('Empty room sprite')
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

// Store the isolated sprites side by side with the three matching maps
// stacked vertically. The app only fetches this sheet for individual pieces.
function pack(parts) {
  const frames = {}
  let width = 0, height = 0
  for (const [id, { color }] of Object.entries(parts)) {
    const frame = bounds(color)
    frames[id] = { ...frame, offset: width }
    width += frame.width
    height = Math.max(height, frame.height)
  }
  const sheet = new PNG({ width, height: 3 * height })
  for (const [id, { x, y, width: w, height: h, offset }] of Object.entries(frames)) {
    const { color, material, light } = parts[id]
    PNG.bitblt(color, sheet, x, y, w, h, offset, 0)
    PNG.bitblt(material, sheet, x, y, w, h, offset, height)
    PNG.bitblt(light, sheet, x, y, w, h, offset, height * 2)
  }
  return { sheet, atlas: { width, height, frames } }
}

export function exportsForRoom() {
  const scene = assemble()
  const lighting = lightScene(scene)
  const { room, parts } = composite(scene, lighting)
  const { sheet, atlas } = pack(parts)
  // Save the geometry and IDs with the PNGs so consumers can position and
  // identify each layer without inferring its support from opaque pixels.
  const layout = {
    size, grid, footprints: pieces, props, pieceIds, surfaces,
    atlas, stations: stationOutlines(room.material),
  }
  // The tab icon uses the unobstructed head, including the antenna.
  const icon = new PNG({ width: 24, height: 24 })
  PNG.bitblt(sheet, icon, atlas.frames['seated-assistant'].offset + 11, 0, 18, 22, 3, 1)
  const images = { ...lighting.maps, 'furniture/pieces': sheet, 'furniture/assistant-icon': icon }
  for (const [name, img] of Object.entries(room)) images['furniture/scene-' + name] = img
  for (const [name, img] of Object.entries(scene.images)) images['appearance/' + name] = img
  for (const [name, { pixels, tint }] of Object.entries(scene.layers)) {
    images[`furniture/${props[name] ? 'decor' : 'sprites'}/${name}`] = pixels
    if (pieceIds[name]) images[`furniture/tints/${name}`] = tint
  }
  const decorated = blank()
  const data = { color: room.color.data, material: room.material.data, light: room.light.data }
  decorated.data.set(paintRoom(data, defaultAppearance))
  images['furniture/room-decorated'] = decorated
  // Keep the seated cutout in the picker and downloadable still only.
  delete scene.layers['seated-assistant']
  const live = composite(scene, lightScene(scene)).room
  layout.liveStations = stationOutlines(live.material)
  for (const [name, img] of Object.entries(live)) images['furniture/live-' + name] = img
  const still = blank()
  still.data.set(paintRoom({
    color: live.color.data, material: live.material.data, light: live.light.data,
  }, defaultAppearance))
  images['furniture/live-room'] = still
  return { images, layout }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const destination = process.argv[2] ?? assets
  const { images, layout } = exportsForRoom()
  for (const [stem, image] of Object.entries(images)) {
    const path = join(destination, stem + '.png')
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, PNG.sync.write(image))
  }
  writeFileSync(join(destination, 'furniture/layout.json'), JSON.stringify(layout) + '\n')
  console.log(`Wrote ${Object.keys(images).length} mailroom layers to ${destination}`)
}
