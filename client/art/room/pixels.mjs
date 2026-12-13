// Integer pixel art. Every paint operation writes the colour AND its material
// membership, including outlines. A piece of brass, a letter, etc. clears the
// paint underneath it, even when both happen to be the same RGB colour.
import { PNG } from 'pngjs'
import { roomSize as size } from '../../src/features/room/roomFurniture.ts'
import { cherry, olive, ramp, rgb } from '../../src/features/room/roomPalette.ts'

export { size, cherry, olive, ramp, rgb }
export const blank = () => new PNG({ width: size, height: size })
export const clamp = (n, max = 1) => Math.min(max, Math.max(0, n))
export const byte = (n) => Math.round(clamp(n, 255))
export const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f)
export const falloff = (x, y, rx, ry) => Math.exp(-0.5 * ((x / rx) ** 2 + (y / ry) ** 2))

// Stable, small-scale material variation, independent of draw order.
export function grain(x, y) {
  let n = Math.imul(Math.floor(x), 1136930381) ^ Math.imul(Math.floor(y), 15485863)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return (n >>> 0) / 2147483648 - 1
}

export const pine = ramp('060719','0a1416','0a2e1a','18512a','236c30','358840','55aa54','8ac863','e3f597')
export const brass = ramp('53162a','b13b19','f68b15','ffe02d','fff6ad')

export function put(bitmap, x, y, color, alpha = 255) {
  const i = 4 * (size * y + x)
  bitmap.data[i] = byte(color[0])
  bitmap.data[i + 1] = byte(color[1])
  bitmap.data[i + 2] = byte(color[2])
  bitmap.data[i + 3] = alpha
}

export class Sprite {
  pixels = blank()
  tint = blank()

  constructor(palette) {
    this.palette = palette
  }

  paint(x, y, tone, palette = this.palette) {
    const v = Math.max(12, byte(tone))
    this.detail(x, y, palette[v])
    put(this.tint, x, y, [v, v, v])
  }

  detail(x, y, color) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= size || y < 0 || y >= size) {
      throw new Error(`Off grid: ${x},${y}`)
    }
    put(this.pixels, x, y, color)
    put(this.tint, x, y, [0, 0, 0], 0)
  }
}

// Floor coordinates u, v increase along the two walls. Each square projects
// to a 2:1 diamond. z is the height above the floor, in native pixels.
export const grid = { origin: [125, 110], span: 106 }

export function project(u, v, z = 0) {
  const [x, y] = grid.origin
  return [x + u - v, y + (u + v) / 2 - z]
}

export function ground(x, y) {
  const [cx, cy] = grid.origin
  return [y - cy + (x - cx) / 2, y - cy - (x - cx) / 2]
}

export const pieces = {
  // u, v, width, depth, height
  'filing-cabinet': [10, 3, 22, 12, 59],
  'mail-shelf': [34, 3, 60, 12, 66],
  'wall-shelf': [0, 70, 9, 16, 65],
  'parcel-shelf': [3, 78, 11, 23, 39],
  'compose-desk': [2, 34, 15, 29, 30],
  'assistant-chair': [19, 39, 11, 13, 15],
  'outgoing-cart': [61, 87, 16, 13, 22],
  'trash-can': [95, 5, 10, 10, 18],
}

// The desk has two inset legs, with the other end resting on the drawers.
// The same footprints must be used by the modeller and shadow pass.
export function deskParts([u, v, w, d, h]) {
  return {
    top: [u - 1, v - 1, w + 2, d + 2, h],
    legs: [u + 1, u + w - 4].map(x => [x, v + 1, 3, 3, h - 3]),
    pedestal: [u + 1, v + d - 14, w - 2, 13, h - 3],
  }
}

// A solid box with a top, front and right face. Column runs on the same
// integer lattice share edges with the next box. The callback also works
// for inset panels and open frames, where some faces are deliberately absent.
export function box([u, v, w, d, h], height, { top, front, side }) {
  const [x, y] = project(u, v + d, h)
  for (let i = 0; i < w + d; i++) {
    const back = Math.floor(y + Math.abs(i + 0.5 - d) / 2 - d / 2)
    const edge = Math.floor(y - Math.abs(i + 0.5 - w) / 2 + w / 2)
    if (top) {
      for (let j = back; j < edge; j++) {
        const s = j + 0.5 - y + (i + 0.5) / 2
        top(x + i, j, s, i + 0.5 - s, w, d)
      }
    }
    const face = i < w ? front : side
    if (face) {
      for (let j = 0; j < height; j++) {
        face(x + i, edge + j, i < w ? i : i - w, j, i < w ? w : d, height)
      }
    }
  }
}

export function timber(sprite, dims, thickness, light = 0, palette = sprite.palette) {
  const edge = (bias) => (x, y, i, j, w) => {
    const end = Math.min(i, w - 1 - i)
    const glint = grain(Math.floor(i / 3), Math.floor(x / 6))
    const stripe = j === 0 ? 171 + glint * 22 : j === thickness - 1 ? 35 : 108
    sprite.paint(x, y, stripe + bias + grain(x, y) * 6 + (end ? 0 : -30) + light, palette)
  }
  box(dims, thickness, {
    top(x, y, s, t, w, d) {
      const margin = Math.min(s, t, w - s, d - t)
      const line = w > d ? t : s
      const along = w > d ? s : t
      const knot = grain(Math.floor(along / 8), Math.floor(line * 2))
      const back = t > d - 0.8 || s < 0.8
      const bevel = t < 0.85 || s > w - 0.85
      const value = back && margin < 0.65 ? 47 : bevel ? 175 + knot * 12 : 142 + knot * 10
      sprite.paint(x, y, value + light + grain(x, y) * 4, palette)
    },
    front: edge(2), side: edge(-29),
  })
}

export function legs(sprite, [u, v, w, d], height, width, palette = sprite.palette) {
  for (const a of [0, w - width]) {
    for (const b of [0, d - width]) {
      const face = (bias) => (x, y, i, j) => {
        const value = i === 0 ? 40 : i === 1 ? 145 : 110
        const shade = clamp((height - j) / 5)
        sprite.paint(x, y, value * (0.45 + 0.55 * shade) + bias + grain(x, y) * 4, palette)
      }
      box([u + a, v + b, width, width, height], height, { front: face(0), side: face(-37) })
    }
  }
}
