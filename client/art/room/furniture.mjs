import { bin, filingCabinet, pigeonholes, writingDesk } from './cabinets.mjs'
import { Sprite, box, cherry, grain, legs, olive, pine, project, ramp, timber, pieces } from './pixels.mjs'

const kraft = ramp('361025','78231c','b64621','e77432','ffb967','ffdfae','fff6de')
const blue = ramp('0a123a','0d47b4','377bef','afeeff')
const red = ramp('720f28','d71729','ff4339','ffb398')

function plantStand(dims) {
  const sprite = new Sprite(cherry)
  const [u, v, w, d, h] = dims
  for (const offset of [2, d - 5]) {
    box([u, v + offset, w - 2, 2, h - 3], 6, {
      front(x, y, i, j) { if (i + j < 7) sprite.paint(x, y, 84 - j * 8) },
      side(x, y, i, j) { if (!j) sprite.paint(x, y, 61) },
    })
  }
  timber(sprite, dims, 4, -8)
  return sprite
}

function chair(dims) {
  const sprite = new Sprite(cherry)
  const [u, v, w, d, h] = dims
  legs(sprite, dims, h - 2, 3)
  timber(sprite, dims, 3, -5)
  timber(sprite, [u, v, w, d, h + 1], 2, -17, pine)
  // Keep the near rail available as an occlusion mask for the seated sprite.
  const rail = new Sprite(cherry)
  for (const b of [0, d - 2]) {
    timber(rail, [u + w - 2, v + b, 2, 2, h + 12], 12, 3)
  }
  timber(rail, [u + w - 2, v - 1, 2, d + 2, h + 13], 4, 21, olive)
  sprite.rail = rail.pixels
  for (let i = 0; i < rail.pixels.data.length; i += 4) {
    if (!rail.pixels.data[i + 3]) continue
    rail.pixels.data.copy(sprite.pixels.data, i, i, i + 4)
    rail.tint.data.copy(sprite.tint.data, i, i, i + 4)
  }
  return sprite
}

// The wrapping, mail and seals are fixed-colour details, never part of the
// surrounding enamel. A package can be recessed behind either rail.
function parcel(sprite, dims, height, sealed = false) {
  const ribbon = (s, w) => Math.abs(s - w / 2) <= 0.8
  const face = bias => (x, y, i, j, w) => {
    const tape = ribbon(i + 0.5, w)
    const shade = Math.min(0, j - 3) * 28 - (i === w - 1 ? 46 : i === 0 ? 27 : 0)
    const v = (tape ? 184 : 115) + bias + shade + grain(x, y) * 8
    const fold = Math.abs(i - (w - 1) / 2)
    if (sealed && bias > 0 && j >= 2) {
      const paper = 229 - (j - 3) * 6 - (i === w - 1 ? 55 : 0)
      const seal = j >= 5 && j <= 7 && fold <= (j === 7 ? 0.8 : 1.5)
      const flap = Math.abs(5.7 - fold / 1.6 - j) <= 0.7
      sprite.detail(x, y, seal ? red[j === 5 ? 145 : 69] : kraft[paper - (flap ? 79 : 0)])
    } else sprite.detail(x, y, kraft[Math.max(0, Math.round(v))])
  }
  box(dims, height, {
    front: face(-42), side: face(6),
    top(x, y, s, t, w, d) {
      const value = ribbon(s, w) || ribbon(t, d) ? 220 : 151
      sprite.detail(x, y, kraft[value + Math.floor(grain(x, y) * 9)])
    },
  })
}

function rack(dims) {
  const sprite = new Sprite(olive)
  const [u, v, w, d, h] = dims
  legs(sprite, dims, h, 2)
  for (const z of [7, 22]) {
    timber(sprite, [u, v, w, d, z], 3)
    parcel(sprite, [u + 1, v + 2, 9, 8, z + (z === 7 ? 10 : 12)], z === 7 ? 10 : 12)
    // Leave the last two units for the uprights at the near end.
    parcel(sprite, [u + 1, v + 11, w - 2, d - 13, z + 10], 10, z === 7)
  }
  // Corner uprights cover the cargo on the two visible sides only.
  for (const a of [0, w - 2]) {
    for (const b of [0, d - 2]) {
      if (!a && !b) continue
      const face = side => (x, y, i, j) => {
        const band = (j === 1 || j === 16 || j === 31) ? 19 : 0
        const value = side ? (i ? 30 : 99) : (i ? 168 : 58)
        sprite.paint(x, y, value + band - Math.max(0, j - h + 4) * 12 + grain(x, y) * 4)
      }
      box([u + a, v + b, 2, 2, h], h, { front: face(false), side: face(true) })
    }
  }
  timber(sprite, dims, 4, 7)
  return sprite
}

function cart(dims) {
  const sprite = new Sprite(olive)
  const [u, v, w, d, h] = dims
  // Put each axle three pixels above the floor and tuck the wheel under the rail.
  for (const a of [2, w - 2]) {
    for (const b of [2, d - 2]) {
      const [cx, cy] = project(u + a, v + b, 3)
      for (let i = -2; i <= 2; i++) {
        for (let j = -3; j <= 3; j++) {
          if (i * i + j * j > 10) continue
          const shadow = i * i + j * j > 5 || i > 1
          sprite.paint(cx + i, Math.floor(cy) + j, shadow ? 15 : i === 0 && !j ? 211 : 127 - i * 34)
        }
      }
    }
  }
  timber(sprite, [u, v, w, d, 9], 3, 3)
  parcel(sprite, [u + 2, v + 2, w - 4, d - 4, h - 4], h - 13)
  for (const a of [0, w - 2]) {
    for (const b of [0, d - 2]) {
      if (!a && !b) continue
      box([u + a, v + b, 2, 2, h - 3], h - 11, {
        front(x, y, i) { sprite.paint(x, y, i ? 166 : 47) },
        side(x, y, i) { sprite.paint(x, y, i ? 24 : 92) },
      })
    }
  }
  // A continuous back handle on the far side.
  for (const a of [0, w - 2]) timber(sprite, [u + a, v, 2, 2, h + 9], 10, -7)
  timber(sprite, [u, v, w, 2, h + 10], 3, 3)
  timber(sprite, dims, 4, 6)
  for (let index = 0; index < 3; index++) {
    const palette = [blue, blue, red][index]
    box([u + 2 + index * 4, v + 3, 4, d - 5, h + 5 + index % 2], 6 + index % 2, {
      top(x, y, s, t) {
        sprite.detail(x, y, s < 1.2 ? palette[123 + Math.floor(t * 9)] : kraft[245])
      },
      front(x, y, i, j) {
        sprite.detail(x, y, i < 1 ? palette[120 - j * 14] : kraft[221 - j * 9])
      },
      side(x, y, i, j) {
        const seal = (j - 3) ** 2 + (i - 4) ** 2 <= 2
        sprite.detail(x, y, seal ? red[126] : kraft[220 - 8 * j - 3 * i])
      },
    })
  }
  return sprite
}

export function furniture() {
  const models = {
    'wall-shelf': plantStand,
    'filing-cabinet': filingCabinet,
    'mail-shelf': pigeonholes,
    'compose-desk': writingDesk,
    'assistant-chair': chair,
    'parcel-shelf': rack,
    'outgoing-cart': cart,
    'trash-can': bin,
  }
  return Object.fromEntries(Object.entries(models).map(([id, model]) => [id, model(pieces[id])]))
}
