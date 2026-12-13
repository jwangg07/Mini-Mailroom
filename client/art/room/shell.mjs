import { surfaces } from '../../src/features/room/roomFurniture.ts'
import { oak, glazing, plaster, panel } from '../../src/features/room/roomPalette.ts'
import { blank, byte, cherry, falloff, grain, grid, ground, mix, olive, put, ramp, rgb, size } from './pixels.mjs'

const sky = {
  original: ramp('060929','081956','003593','004bde','3470ff'),
  moonlit: ramp('110f39','221c5a','403282','815692','df8a95'),
  daylight: ramp('3784ce','63b8e4','a4dcea','ffe5a3','ffca79'),
}
const stars = [[73,67],[77,59],[77,76],[89,70],[92,74],[74,79],[84,58],[85,72],[75,82],[80,55]]
const mod = (i, n) => (i % n + n) % n

// A window on the u = 0 wall. Pane membership is also used to project light
// through the arch and the two glazing bars onto receiving surfaces.
export function windowPart(v, z) {
  const dx = Math.abs(42 - v)
  const border = Math.max(Math.hypot(dx, Math.max(0, z - 68)) - 15, 47 - z)
  if (border > 0 || (z < 48 && dx > 14)) return
  if (border < -3.5) {
    const dz = Math.floor(z) - 62
    if (Math.abs(dz) <= 1) return { palette: glazing, tone: [50, 87, 134][dz + 1] }
    if (dx < 1) return { palette: glazing, tone: v > 42 ? 63 : 119 }
    return 'pane'
  }
  let tone = border < -2.65 ? 51 : 105 + 12 * (dx / 15)
  if (border > -1) tone = 26
  else if (z < 51) tone = z < 49 ? 101 : 142
  return { palette: olive, tone }
}

function skyPixel(view, x, y) {
  const day = view === 'daylight'
  const dusk = view === 'moonlit'
  const dx = x - (dusk ? 76 : 89)
  const dy = y - (dusk ? 64 : 58)
  const dist = Math.hypot(dx, dy)
  const glow = falloff(dx, dy, 5.7, 5.7)
  const horizon = sky[view][byte(23 + 6.9 * (y - 52))]
  const light = rgb(day ? 'fff6b5' : '9edbff')
  const crescent = Math.hypot(dx + 2, dy + 1.6) > 3.85
  if (dist < 4 && (day || crescent)) return rgb(day ? 'fffad5' : dist < 3.2 ? 'edffff' : 'aff6ff')
  if (day) {
    const cloud = (cx, cy) => {
      const i = x - cx
      return Math.abs(i) <= 7 && y <= cy && (y >= cy - 1 ||
        (i + 2) ** 2 + (y - cy) ** 2 <= 14 || (i - 2) ** 2 + (y - cy) ** 2 <= 6)
    }
    if (cloud(75, 65) || cloud(91, 71) || cloud(75, 81)) {
      return mix(horizon, rgb('fff8de'), 0.85)
    }
  } else {
    for (const [sx, sy] of stars) {
      const r = Math.abs(x - (dusk ? 166 - sx : sx)) + Math.abs(y - sy)
      if (r === 0) return rgb('dcfbff')
      if (r === 1) return mix(horizon, light, 0.17)
    }
  }
  return mix(horizon, light, glow * (day ? 0.9 : 0.39))
}

export function shell() {
  const images = {}
  const bitmap = name => images[name] ??= blank()
  const base = bitmap('room-base')
  const map = bitmap('surface-map')
  const [cx, cy] = grid.origin

  for (let y = 0; y < size; y++) {
    for (let x = cx - grid.span; x < cx + grid.span; x++) {
      const side = Math.abs(x + 0.5 - cx)
      const wall = Math.floor(cy + side / 2)
      const edge = Math.floor(cy + grid.span - side / 2)
      const z = wall - y
      const f = grain(x, y)
      const edgeDist = edge - y
      const corner = Math.exp(-side / 5)
      const brush = grain(Math.floor(x / 5), Math.floor(z / 7))
      function surface(id, palette, tone) {
        const shade = byte(tone)
        put(base, x, y, palette[shade])
        put(map, x, y, [id, shade, id])
      }
      function finish(name, tone) {
        const value = byte(tone)
        put(bitmap(name), x, y, [value, value, value])
      }

      if (edgeDist < -5 || z > 92) continue
      if (z <= 0) {
        const [u, v] = ground(x + 0.5, y + 0.5)
        const seam = mod(Math.floor(v), 9)
        const end = mod(Math.floor(u) + 14 * Math.floor(v / 9), 46)
        const shade = 142 + (y - 160) * 0.18 - 22 * Math.exp(z / 4) + 3 * f
        const grainLine = grain(Math.floor(u / 7), Math.floor(v)) * 4
        const plank = grain(Math.floor(v / 9), Math.floor((u + 14 * Math.floor(v / 9)) / 46))
        const board = (seam === 0 ? -73 : seam === 1 ? 13 : 0) + plank * 5
        const tile = Math.min(mod(Math.floor(u), 14), mod(Math.floor(v), 14))
        if (edgeDist <= 0) {
          const cut = (x < cx ? 101 : 73) + 3 * edgeDist + f * 3 - (edgeDist === -5 ? 20 : 0)
          surface(surfaces.floorEdge, oak, cut + (seam ? 0 : -16))
          finish('stone-tile', cut - (tile ? 0 : 23))
          finish('wood-planks', cut + (seam ? 0 : -16))
          finish('solid-painted', cut)
        } else {
          const lip = edgeDist === 1 ? 36 + 12 * f : 0
          const value = shade + lip
          surface(surfaces.floor, oak, value + board + grainLine)
          finish('solid-painted', value + brush * 2)
          finish('stone-tile', value + (tile === 0 ? -43 : tile === 1 ? 16 : 0)
            + grain(Math.floor(u / 14), Math.floor(v / 14)) * 8)
          finish('wood-planks', value + board + grainLine + (end === 0 ? -38 : 0) + (end === 1 ? 9 : 0))
        }
        continue
      }

      if (z > 86 || side >= grid.span - 4) {
        const top = [48, 90, 141, 174, 151, 119]
        const post = [48, 108, 87, 47]
        let tone = z > 86 ? top[z - 87] : post[Math.floor(side) - grid.span + 4]
        tone += f * 5 - (x > cx ? 10 : 0)
        surface(surfaces.roofTrim, cherry, tone)
        finish('trim-painted', tone + 12)
        finish('trim-stained-wood', tone + grain(Math.floor(side / 7), z) * 13 - 4)
        continue
      }

      const part = x < cx ? windowPart(side, cy + side / 2 - y) : undefined
      if (part === 'pane') {
        for (const view of Object.keys(sky)) {
          const color = skyPixel(view, x, y)
          put(view === 'original' ? base : bitmap(view), x, y, color)
        }
        put(map, x, y, [surfaces.windowPanes, 0, surfaces.windowPanes])
      } else if (part !== undefined) {
        const tone = part.tone + f * 5
        surface(part.palette === glazing ? surfaces.windowBars : surfaces.windowFrame, part.palette, tone)
        finish('frame-painted', part.tone + 20)
        finish('frame-stained-wood', tone + grain(Math.floor(x / 3), Math.floor(y / 3)) * 15)
      } else if (z <= 33) {
        const wainscot = Math.floor(side) % 6
        const shadow = 25 * corner + (x < cx ? 0 : 8)
        const trim = z >= 29 ? [65, 85, 130, 159, 124][z - 29] : z <= 2 ? 65 + 30 * z : 104
        const body = trim - shadow + f * 3
        const rib = z > 2 && z < 29 ? wainscot === 0 ? -26 : wainscot === 1 ? 10 : 0 : 0
        surface(surfaces.baseboards, panel, body + rib)
        finish('trim-painted', body + 18 + 0.28 * rib)
        finish('trim-stained-wood', body + rib + grain(Math.floor(z / 6), x) * 9)
      } else {
        const ambient = 149 - corner * 19 - 30 * Math.exp((z - 86) / 3)
          - 20 * Math.exp((33 - z) / 6) - (side < 1 ? 64 : 0) - (x < cx ? 6 : 0)
        const paper = ambient + brush * 5 + grain(Math.floor(x / 3), Math.floor(z / 5)) * 4
        surface(surfaces.wall, plaster, paper + 2 * f)
        finish('smooth-plaster', ambient + f * 3 + brush * 2)
        const row = Math.floor(z / 6)
        const col = Math.floor(side + 6 * row)
        const mortar = Math.min(z % 6, col % 12)
        const brick = grain(row, Math.floor(col / 12)) * 7
        finish('painted-brick', ambient + (mortar ? brick : -23) + (mortar === 1 ? 6 : 0) + f * 3)
        const board = Math.floor(side) % 7
        finish('wood-paneling', ambient + (board === 0 ? -44 : board === 1 ? 12 : 0)
          + grain(x, Math.floor(z / 11)) * 6 + f * 2)
      }
    }
  }
  return images
}
