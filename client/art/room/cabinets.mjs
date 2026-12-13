import { Sprite, box, brass, cherry, clamp, deskParts, grain, olive, pine, project, ramp, rgb, timber } from './pixels.mjs'

const paper = ramp('551c1a','b84327','ef8750','ffd299','fff7d6')

// Bitmap details are in coordinates local to a compartment. They follow
// the shelf's slope, including the seals and the spines of the envelopes.
const stationery = {
  letter: [
    ' 22333321 ',
    '3544444321',
    '4245554211',
    '3423431231',
    '343RR23321',
    '432rR34321',
    '4232343321',
    '3211223321',
  ],
  files: [
    ' 32       ',
    '451 33 21 ',
    '4413432531',
    '4314322431',
    '4314321431',
    '4314321431',
    '4314321431',
    '4314321431',
    '3213211321',
  ],
  folder: [
    ' 4323222  ',
    '3543454341',
    'ggg5532ggg',
    'ggghggggGg',
    'GGGhygGGGg',
    'GGGggGGGGd',
    'GGGGGGGGdd',
    'GGGGGGGddd',
  ],
  box: [
    ' rRRrrrRr ',
    'rRRRRRRRrr',
    'rRrRRRrrrr',
    'rrRryrrrrr',
    'rrrRrrrrrr',
    'rrrrrrrrrr',
    'rrrrrrrrrr',
  ],
}
const inks = {
  R: 'ff1827', r: 'b50821', g: '85a512', G: '466915', h: 'd1d927', y: 'ffb522', d: '253918',
}
const mail = [
  ['letter', 'files', 'folder', 'files', 'letter'],
  ['letter', 'files', 'letter', 'files', 'box'],
  ['files', 'letter', 'letter', 'letter', 'files'],
]

function compartment(sprite, x, y, i, j) {
  const row = Math.floor(j / 12)
  const col = Math.floor(i / 12)
  const a = i % 12
  const b = j % 12
  const f = grain(x, y) * 9
  if (a < 2 || b >= 10) {
    const rail = b === 10 ? 135 : b === 11 ? 58 : a === 0 ? 65 : 116
    sprite.paint(x, y, rail + f + 12 * grain(col, b))
    return
  }
  const name = mail[row][col]
  const rows = stationery[name]
  const symbol = rows[b - 10 + rows.length]?.[a - 2]
  if (symbol && symbol !== ' ') {
    const c = inks[symbol] ? rgb(inks[symbol]) : paper[Number(symbol) * 49]
    const shade = (a === 11 ? 0.53 : 1) * (b === 9 ? 0.83 : 1)
      + 0.04 * grain(row + 1, col + 2) + f / 140
    sprite.detail(x, y, c.map(v => v * shade))
  } else {
    // The cubby is painted right up to the recess behind the letters.
    sprite.paint(x, y, 12 + f + b * 1.4)
  }
}

function pull(sprite, x, y, i, j, wide) {
  const rows = wide ? ['62   36', '9899997', ' 67775 '] : [' 9986', '89976', ' 6643']
  const mark = rows[j]?.[i]
  if (mark && mark !== ' ') sprite.detail(x, y, brass[Number(mark) * 26 + Math.floor(grain(x, y) * 8)])
}

function panel(sprite, x, y, i, j, w, h, body) {
  let tone = body
  if (i === 0 || j === 0) tone -= 84
  else if (i === w - 1 || j === h - 1) tone -= 40
  else if (j === 1 || i === 1) tone += 25
  else tone += 12 * (i / w - j / h)
  // A little contact shadow below the pull.
  if (Math.abs(i - w / 2) < 3.5 && j > h - 5 && j < h - 2) tone -= 37
  sprite.paint(x, y, tone + 6 * grain(x, y))
}

function endPanel(sprite, x, y, i, j, w, h) {
  const k = Math.min(i, w - i - 1, j, h - j - 1)
  const tone = k === 0 ? 28 : k === 1 ? 114 : k === 2 ? 71 : 88
  sprite.paint(x, y, tone + grain(i, Math.floor(j / 8)) * 5 + grain(x, y) * 3)
}

export function pigeonholes(dims) {
  const sprite = new Sprite(cherry)
  const [u, v, w, d, h] = dims
  box(dims, h, {
    front(x, y, i, j) {
      if (i === 0 || i === w - 1) sprite.paint(x, y, i === 0 ? 52 : 53)
      else if (j < 4) sprite.paint(x, y, 32)
      else if (j < 40) compartment(sprite, x, y, i, j - 4)
      else if (j < 43) sprite.paint(x, y, 30)
      else if (j < 63) {
        panel(sprite, x, y, i % 12, (j - 43) % 10, 12, 10, 132)
        pull(sprite, x, y, i % 12 - 4, (j - 43) % 10 - 3)
      } else sprite.paint(x, y, [151, 93, 39][j - 63] + grain(x, y) * 12)
    },
    side: endPanel.bind(null, sprite),
  })
  timber(sprite, [u - 1, v + d, w + 2, 1, h - 39], 3, -7)
  timber(sprite, [u - 1, v - 1, w + 2, d + 2, h], 4, -10)
  return sprite
}

export function filingCabinet(dims) {
  const sprite = new Sprite(pine)
  const [u, v, w, d, h] = dims
  box(dims, h, {
    front(x, y, i, j) {
      const margin = Math.min(i, w - i - 1)
      const drawer = (j - 4) % 13
      if (margin < 2 || j < 4 || j >= 56) {
        const base = margin === 0 || j === 58 || j === 3 ? 37 : 95
        sprite.paint(x, y, base + grain(x, y) * 7)
        return
      }
      panel(sprite, x, y, i - 2, drawer, w - 4, 13, 123)
      const a = i - 7
      if (a >= 0 && a < 8 && drawer >= 2 && drawer < 6) {
        const shade = a === 7 || drawer === 5 ? 112 : drawer === 2 ? 203 :
          a > 1 && a < 6 && drawer === 4 ? 134 : 178
        sprite.detail(x, y, paper[shade + Math.floor(grain(x, y) * 14)])
      }
      pull(sprite, x, y, a, drawer - 7, true)
    },
    side(x, y, i, j, width, height) {
      const k = Math.min(i, width - i - 1, j, height - j - 1)
      sprite.paint(x, y, (k === 0 ? 35 : k === 1 ? 100 : 76) + grain(x, y) * 4)
    },
  })
  timber(sprite, [u - 1, v - 1, w + 2, d + 2, h], 3, 5)
  return sprite
}

export function writingDesk(dims) {
  const sprite = new Sprite(cherry)
  const [u, v, w, d, h] = dims
  // A rear support, an apron and a pedestal with knee space for the chair.
  const { legs, pedestal, top } = deskParts(dims)
  for (const leg of legs) {
    box(leg, leg[4], {
      front(x, y, i, j) { sprite.paint(x, y, [40, 111, 79][i] - j) },
      side(x, y, i, j) { sprite.paint(x, y, [61, 81, 38][i] - j) },
    })
  }
  timber(sprite, [u + 1, v + 1, w - 2, d - 2, h - 3], 5, -53)
  box(pedestal, pedestal[4], {
    front: endPanel.bind(null, sprite),
    side(x, y, i, j, width, height) {
      if (j < 2 || j >= height - 1) {
        sprite.paint(x, y, j === height - 1 ? 65 : 48)
      } else {
        const row = (j - 2) % 8
        panel(sprite, x, y, i, row, width, 8, 114)
        pull(sprite, x, y, i - 4, row - 2)
      }
    },
  })
  timber(sprite, top, 4, 6)
  return sprite
}

export function bin(dims) {
  const sprite = new Sprite(olive)
  const [u, v, w, d, h] = dims
  const [cx, cy] = project(u + w / 2, v + d / 2, h).map(Math.floor)
  // A circular opening projects to a 2:1 ellipse. Taper towards the base.
  const lip = w / Math.SQRT2
  const foot = lip * 0.84
  for (let i = -Math.floor(lip); i <= lip; i++) {
    const rim = Math.round(0.5 * Math.sqrt(lip * lip - i * i))
    const bottom = h + Math.round(0.5 * Math.sqrt(Math.max(0, foot * foot - i * i)))
    for (let j = -rim; j <= bottom; j++) {
      const radius = lip - (lip - foot) * j / h
      const sheen = 1 - clamp(Math.abs(i + 3) / 8)
      let tone
      if (j <= rim + 1) {
        const q = (i * i + 4 * j * j) / (lip * lip)
        if (q < 0.48) tone = 12 + 6 * j
        else if (j === rim + 1) tone = 52
        else if (q > 1) tone = 39
        else tone = 106 + sheen * 65 + (j < 0 ? 15 : 0)
      } else {
        if (Math.abs(i) > radius) continue
        tone = 69 + sheen * 65 + grain(i, 7) * 5
        if (Math.abs(i) > radius - 1 || j >= bottom) tone = 32
        else if (j === rim + 2) tone -= 35
      }
      sprite.paint(cx + i, cy + j, tone + grain(i, j) * 4)
    }
  }
  return sprite
}
