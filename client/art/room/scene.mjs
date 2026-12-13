import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { pieceIds } from '../../src/features/room/roomFurniture.ts'
import { blank, pieces, project, size, Sprite } from './pixels.mjs'
import { furniture } from './furniture.mjs'
import { shell } from './shell.mjs'

// Props are hand-masked cutouts from the original mailroom. Anchor them to
// the supporting plane, not to a bounding box in the finished illustration.
// Each entry is [support, local u, local v, pivot x, pivot y].
export const props = {
  'wall-plant': ['wall-shelf', 4, 7, 16, 18],
  'filing-cabinet-parcels': ['filing-cabinet', 13, 6, 11, 16],
  'mail-shelf-parcels': ['mail-shelf', 17, 6, 13, 19],
  'mail-shelf-plant': ['mail-shelf', 47, 7, 12, 21],
  'desk-lamp': ['compose-desk', 1, 23, 2, 20],
  'desk-tray': ['compose-desk', 6, 24, 9, 9],
  'seated-assistant': ['assistant-chair', 5, 6, 22, 38],
  'parcel-shelf-parcels': ['parcel-shelf', 5, 12, 13, 12],
  'bin-litter': ['trash-can', 5, 5, 4, 2],
  'mail-carrier': [null, 52, 100, 13, 43],
  'floor-parcels': [null, 86, 82, 18, 22],
}

export function anchor(id) {
  const [support, du, dv] = props[id]
  const [u, v, , , z] = pieces[support] ?? [0, 0, 0, 0, 0]
  return project(u + du, v + dv, z).map(Math.floor)
}

function cutout(id) {
  const sprite = new Sprite()
  const [x, y] = anchor(id)
  const [, , , px, py] = props[id]
  function stamp(suffix, target) {
    const source = PNG.sync.read(readFileSync(new URL(`props/${id}${suffix}.png`, import.meta.url)))
    PNG.bitblt(source, target, 0, 0, source.width, source.height, x - px, y - py)
  }
  stamp('', sprite.pixels)
  if (pieceIds[id]) stamp('-tint', sprite.tint)
  return sprite
}

export function assemble() {
  const images = shell()
  const models = furniture()
  const layers = {}

  for (const [id, sprite] of Object.entries(models)) {
    layers[id] = sprite
    for (const [name, [support]] of Object.entries(props)) {
      if (support === id) layers[name] = cutout(name)
    }
  }
  for (const [name, [support]] of Object.entries(props)) {
    if (!support) layers[name] = cutout(name)
  }
  return { images, layers }
}

// Write colour, paint coverage, picking and illumination together. A letter
// laid over a desk must remove the desk's paint ID, tone and light at once.
function stamp(target, sprite, light, p, id, picked) {
  const { pixels, tint } = sprite
  pixels.data.copy(target.color.data, p, p, p + 4)
  target.material.data[p] = tint.data[p + 3] ? pieceIds[id] : 0
  target.material.data[p + 1] = tint.data[p]
  target.material.data[p + 2] = picked
  target.material.data[p + 3] = 255
  light.data.copy(target.light.data, p, p, p + 4)
}

export function composite({ images, layers }, { lights, layerLights }) {
  const room = { color: blank(), material: blank(), light: lights }
  images['room-base'].data.copy(room.color.data)
  images['surface-map'].data.copy(room.material.data)
  const parts = {}
  for (const [id, sprite] of Object.entries(layers)) {
    const owner = pieceIds[id] ? id : props[id][0]
    const picked = pieceIds[owner] ?? 0
    const light = layerLights[id]
    if (owner === id) parts[id] = { color: blank(), material: blank(), light: blank() }
    for (let p = 0; p < size * size * 4; p += 4) {
      if (!sprite.pixels.data[p + 3]) continue
      // The freestanding version keeps the full silhouette. Only the room
      // needs the near chair rail in front of the assistant.
      if (owner) stamp(parts[owner], sprite, light, p, id, picked)
      if (id === 'seated-assistant' && layers['assistant-chair'].rail.data[p + 3]) continue
      stamp(room, sprite, light, p, id, picked)
    }
  }
  return { room, parts }
}
