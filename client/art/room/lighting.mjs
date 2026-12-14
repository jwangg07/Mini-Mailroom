import { pieceIds, surfaces } from '../../src/features/room/roomFurniture.ts'
import { blank, byte, deskParts, falloff, ground, pieces, put, size } from './pixels.mjs'
import { anchor, props } from './scene.mjs'
import { windowPart } from './shell.mjs'

// Blur illumination, never the colour or the object IDs. Narrow kernels for
// contact shadows, wider ones for light scattered by the walls.
function soften(sample, sigma) {
  const radius = Math.ceil(3 * sigma)
  const weights = Array.from({ length: 2 * radius + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / sigma) ** 2))
  const total = weights.reduce((a, b) => a + b)
  let a = new Float32Array(size * size)
  for (let i = 0; i < a.length; i++) a[i] = sample(i % size, Math.floor(i / size))
  for (const stride of [1, size]) {
    const b = new Float32Array(a.length)
    for (let i = 0; i < a.length; i++) {
      const coordinate = stride === 1 ? i % size : Math.floor(i / size)
      const start = Math.max(-radius, -coordinate)
      const end = Math.min(radius, size - 1 - coordinate)
      for (let k = start; k <= end; k++) {
        b[i] += a[i + k * stride] * weights[k + radius] / total
      }
    }
    a = b
  }
  return a
}

const { top: desktop, legs: deskLegs, pedestal } = deskParts(pieces['compose-desk'])

// Back-project a ray towards the window along a slight diagonal.
// Test the arched aperture and its glazing bars, then the same desktop and
// chair planes used by the modeller. The seated figure has a rounded head
// and narrower body. The small amount of scattered light softens its shadow.
const run = 0.8
const drift = 0.2
function transmitted(u, v, z, seated) {
  const at = x => v + (u - x) * drift
  if (windowPart(at(0), z + u / run) !== 'pane') return 0
  const [a, b, w, d, h] = desktop
  const atDesk = u - (h - z) * run
  if (h > z && atDesk >= a && atDesk <= a + w && at(atDesk) >= b && at(atDesk) <= b + d) return 0
  const [s, t, sw, sd, seat] = pieces['assistant-chair']
  if (u <= s) return 1
  const atSeat = u - (seat + 1 - z) * run
  if (z < seat && atSeat >= s && atSeat <= s + sw && at(atSeat) >= t && at(atSeat) <= t + sd) return 0
  const railU = s + sw - 1
  const rail = z + (u - railU) / run - seat
  if (rail >= 9 && rail <= 13 && at(railU) >= t - 1 && at(railU) <= t + sd + 1) return 0.12
  if (!seated) return 1
  const [, du, dv] = props['seated-assistant']
  const across = at(s + du) - t - dv
  const rise = z + (u - s - du) / run - seat
  if ((across / 4.9) ** 2 + ((rise - 20) / 8.5) ** 2 < 1) return 0.12
  return Math.abs(across) <= 3.5 && rise >= 0 && rise <= 15 ? 0.12 : 1
}

function distanceToBase(u, v, [x, y, w, d]) {
  return Math.hypot(Math.max(0, x - u, u - x - w), Math.max(0, y - v, v - y - d))
}

// Grounding uses the actual support area. For open frames a broad, lighter
// shadow under the seat/tray is distinct from the four small foot contacts.
function furnitureShadow(id, u, v) {
  const [a, b, w, d, height] = pieces[id]
  const x = u - a
  const y = v - b
  const outside = distanceToBase(u, v, pieces[id])
  if (outside > 16) return 0
  // The broad shadow leans away from the window. Foot contacts stay put.
  const offset = Math.min(6, height * 0.16)
  const projected = distanceToBase(u - offset, v, pieces[id])
  const soft = 0.21 * Math.exp(-0.5 * (outside / 4.1) ** 2)
    + 0.14 * Math.exp(-0.5 * (projected / 3.6) ** 2)
  if (id === 'trash-can') {
    const r = Math.hypot(x - w / 2, y - d / 2)
    return 0.31 * falloff(x - w / 2 - offset, y - d / 2, 6.5, 6.5)
      + 0.66 * Math.exp(-0.5 * (Math.max(0, r - w * 0.42) / 1.6) ** 2)
  }
  if (id === 'mail-shelf' || id === 'filing-cabinet') {
    return soft + 0.62 * Math.exp(-0.5 * (outside / 1.55) ** 2)
  }
  if (id === 'compose-desk') {
    const base = distanceToBase(u, v, pedestal)
    let contact = 0.61 * Math.exp(-0.5 * (base / 1.9) ** 2)
    for (const leg of deskLegs) {
      const distance = distanceToBase(u, v, leg)
      contact = Math.max(contact, 0.64 * Math.exp(-0.5 * (distance / 1.6) ** 2))
    }
    return soft + contact
  }
  const inset = id === 'outgoing-cart' ? 2 : id === 'assistant-chair' ? 1.5 : 1
  const dx = Math.min(Math.abs(x - inset), Math.abs(x - w + inset))
  const dy = Math.min(Math.abs(y - inset), Math.abs(y - d + inset))
  return soft + 0.65 * falloff(dx, dy, 2.4, 2.4)
}

function contact(sprite, dx, dy, blur) {
  return soften((x, y) => sprite.data[((y - dy) * size + x - dx) * 4 + 3] / 255 || 0, blur)
}

export function lightScene({ images, layers }) {
  const lampWall = blank()
  const floorLight = blank()
  const floorShadows = blank()
  const lights = blank()
  const layerLights = {}
  const maps = { 'appearance/lamp-walls': lampWall, 'appearance/window-floor': floorLight,
    'furniture/floor-shadows': floorShadows }
  const [standX, standY] = anchor('desk-lamp')
  const [cx, cy] = anchor('mail-carrier')
  const [px, py] = anchor('floor-parcels')
  const beam = soften((x, y) => transmitted(...ground(x + 0.5, y + 0.5), 0, layers['seated-assistant']), 0.88)
  const penumbra = soften((x, y) => beam[y * size + x], 3.5)
  const footprint = Object.keys(pieces).filter(id => id !== 'wall-shelf')
  const carrier = blank()
  const parcels = blank()
  maps['furniture/decor/shadows/mail-carrier'] = carrier
  maps['furniture/decor/shadows/floor-parcels'] = parcels
  const warm = (x, y, w, h) => falloff(x - standX - 13, y - standY + 11, w, h)
  const ambient = (x, y) => falloff(x - 83, y - 67, 64, 52)
  const contactWall = Object.entries(layers).filter(([id]) =>
    ['wall-shelf','mail-shelf','filing-cabinet','parcel-shelf'].includes(props[id]?.[0] ?? id))
    .map(([, sprite]) => contact(sprite.pixels, 1, 2, 2.15))

  for (let i = 0; i < size * size; i++) {
    const x = i % size
    const y = Math.floor(i / size)
    const surface = images['surface-map'].data[4 * i]
    if (!surface || surface === surfaces.windowPanes) continue
    let shadow = 0
    let lamp = 0
    let sun = 0
    if (surface === surfaces.floor) {
      const [u, v] = ground(x + 0.5, y + 0.5)
      for (const id of footprint) shadow = Math.max(shadow, furnitureShadow(id, u, v))
      const shoes = 0.41 * falloff(x - cx, y - cy, 8, 4)
        + 0.55 * falloff(x - cx + 1, y - cy, 7, 1.6)
      const boxes = 0.34 * falloff(x - px, y - py + 1, 16, 7) + 0.6 * Math.max(
        falloff(x - px + 8, y - py - 5, 8, 3.3),
        falloff(x - px - 9, y - py - 4, 8, 3.6),
        falloff(x - px + 3, y - py + 4, 7, 3.8))
      put(floorShadows, x, y, [42, 16, 38], byte(shadow * 255))
      put(carrier, x, y, [42, 16, 38], byte(shoes * 255))
      put(parcels, x, y, [42, 16, 38], byte(boxes * 255))
      shadow = Math.max(shadow, shoes, boxes)
      lamp = 0.16 * falloff(x - standX - 14, y - standY - 28, 28, 19)
      sun = beam[i] * 0.84 + penumbra[i] * 0.21 + 0.05 * falloff(x - 146, y - 150, 30, 18)
      put(floorLight, x, y, [255, 255, 255], byte(sun * 255))
    } else if (surface !== surfaces.floorEdge) {
      for (const ao of contactWall) shadow = Math.max(shadow, ao[i] * 0.82)
      lamp = 0.80 * warm(x + 6, y, 15, 12) + 0.29 * warm(x, y, 26, 21)
      if (surface === surfaces.windowFrame || surface === surfaces.windowBars) lamp *= 0.33
      sun = 0.38 * ambient(x, y)
      put(lampWall, x, y, [255, 255, 255], byte(lamp * 255))
    }
    put(lights, x, y, [255 * lamp, 255 * sun, 255 * shadow])
  }

  for (const [id, { pixels }] of Object.entries(layers)) {
    const layer = layerLights[id] = blank()
    const lampMask = blank()
    const sunMask = blank()
    const occluders = Object.keys(props).filter(name => layers[name] && props[name][0] === id)
      .map(name => contact(layers[name].pixels, 0, 1, 1.3))
    for (let i = 0; i < size * size; i++) {
      const p = i * 4
      if (!pixels.data[p + 3]) continue
      const x = i % size
      const y = Math.floor(i / size)
      const distance = Math.hypot(x - standX - 13, y - standY + 11)
      let lamp = 0.11 * warm(x, y, 36, 34) + 0.035 / (1 + (distance / 55) ** 2)
      let sun = 0.4 * ambient(x, y)
      let shadow = 0
      if (id === 'compose-desk') {
        const h = desktop[4]
        const [u, v] = ground(x + 0.5, y + 0.5 + h)
        const onTop = distanceToBase(u, v, desktop) < 0.6
        lamp += (onTop ? 1.12 : 0.48) * falloff(x - standX - 13, y - standY - 2, 11, 7)
        if (onTop) sun += 0.44 * transmitted(u, v, h, layers['seated-assistant'])
      }
      if (id === 'seated-assistant' || id === 'desk-tray') lamp += 0.22 * warm(x, y, 16, 15)
      if (id === 'desk-lamp') { lamp = 0.03; sun = 0.04 }
      if (id === 'assistant-chair' || id === 'mail-shelf') lamp *= 0.7
      for (const ao of occluders) shadow = Math.max(shadow, ao[i] * 0.85)
      if (layers[id].rail?.data[p + 3]) shadow *= 0.12
      put(lampMask, x, y, [255, 255, 255], byte(lamp * 255))
      put(sunMask, x, y, [255, 255, 255], byte(sun * 255))
      put(layer, x, y, [lamp * 255, sun * 255, shadow * 255])
    }
    if (pieceIds[id]) {
      maps[`furniture/lighting/${id}-lamp`] = lampMask
      maps[`furniture/lighting/${id}-window`] = sunMask
    }
  }
  return { lights, layerLights, maps }
}
