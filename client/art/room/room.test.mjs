import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { PNG } from 'pngjs'
import { finishNames, paintRoom, pieceLayers } from '../../src/features/room/drawFurniture.ts'
import { defaultAppearance, floorFinishes, readRoomAppearance, roomColors,
  saveRoomAppearance, trimFinishes, wallFinishes, windowViews } from '../../src/features/room/roomAppearance.ts'
import { pieceIds, stationPieces, surfaces } from '../../src/features/room/roomFurniture.ts'
import { assets, exportsForRoom } from './export.mjs'
import { stationOutlines } from './outlines.mjs'
import { deskParts, grid, ground, pieces, project, size } from './pixels.mjs'
import { anchor, props } from './scene.mjs'

const { images, layout } = exportsForRoom()
const pixels = stem => images[stem].data
const scene = {
  color: pixels('furniture/scene-color'),
  material: pixels('furniture/scene-material'),
  light: pixels('furniture/scene-light'),
}
const { material, light } = scene
const index = (x, y) => 4 * (x + y * size)
const location = p => `(${p / 4 % size}, ${Math.floor(p / 4 / size)})`
const sample = (image, x, y, channel = 0) => image[index(x, y) + channel]

function render(changes = {}) {
  const appearance = { ...defaultAppearance, ...changes }
  const textures = {}
  for (const [key, name] of Object.entries(finishNames(appearance))) {
    if (name !== 'original') textures[key] = pixels('appearance/' + name)
  }
  return paintRoom(scene, appearance, textures)
}

test('checked-in PNGs, default still and station contours match a fresh export', () => {
  for (const [stem, image] of Object.entries(images)) {
    const actual = PNG.sync.read(readFileSync(join(assets, stem + '.png')))
    const expected = stem === 'furniture/pieces' ? [layout.atlas.width, layout.atlas.height * 3]
      : stem === 'furniture/assistant-icon' ? [24, 24] : [size, size]
    assert.deepEqual([actual.width, actual.height], expected, stem)
    assert.ok(actual.data.equals(image.data), `Stale export: ${stem}. Run npm run room:export`)
  }
  assert.ok(pixels('furniture/room-decorated').equals(Buffer.from(render())))
  assert.deepEqual(JSON.parse(readFileSync(join(assets, 'furniture/layout.json'))), layout)
})

test('the exported layout identifies every paint, pick and prop anchor', () => {
  const { size: length, grid: { origin: [cx, cy], span }, footprints, props: anchors } = layout
  const ids = [...Object.values(layout.pieceIds), ...Object.values(layout.surfaces)]
  const valid = new Set(ids)
  assert.equal(valid.size, ids.length)
  assert.ok(ids.every(id => Number.isInteger(id) && id > 0 && id < 256))
  for (let p = 0; p < material.length; p += 4) {
    if (material[p]) assert.ok(valid.has(material[p]))
    if (material[p + 2]) assert.ok(valid.has(material[p + 2]))
  }
  assert.deepEqual([length, cx - span, cx + span], [size, 19, 231])
  for (const [id, [support, du, dv, px, py]] of Object.entries(anchors)) {
    const [a, b, , , z] = footprints[support] ?? [0, 0, 0, 0, 0]
    const u = a + du
    const v = b + dv
    const x = Math.floor(cx + u - v) - px
    const y = Math.floor(cy + (u + v) / 2 - z) - py
    const src = PNG.sync.read(readFileSync(new URL(`props/${id}.png`, import.meta.url)))
    const layer = images['furniture/decor/' + id]
    const cropped = new PNG({ width: src.width, height: src.height })
    PNG.bitblt(layer, cropped, x, y, src.width, src.height, 0, 0)
    assert.ok(cropped.data.equals(src.data), id)
  }
})

// Flood fill at native resolution. Diagonal steps belong to the same shape.
function components(bitmap, channel, id) {
  const remaining = new Set()
  for (let p = channel; p < bitmap.length; p += 4) {
    if (bitmap[p] === id) remaining.add((p - channel) / 4)
  }
  const result = []
  while (remaining.size) {
    const first = remaining.values().next().value
    const stack = [first]
    remaining.delete(first)
    let area = 0
    while (stack.length) {
      const pixel = stack.pop()
      area++
      for (const dx of [-1, 0, 1]) for (const dy of [-size, 0, size]) {
        if (remaining.delete(pixel + dx + dy)) stack.push(pixel + dx + dy)
      }
    }
    result.push(area)
  }
  return result
}

test('each model has a connected silhouette, complete paint and registered lights', () => {
  for (const [name, id] of Object.entries(pieceIds)) {
    const sprite = pixels(`furniture/${props[name] ? 'decor' : 'sprites'}/${name}`)
    const tint = pixels('furniture/tints/' + name)
    const lamp = pixels(`furniture/lighting/${name}-lamp`)
    const window = pixels(`furniture/lighting/${name}-window`)
    assert.equal(components(sprite, 3, 255).length, 1, name)
    const regions = components(tint, 3, 255)
    // An unpainted pixel entirely enclosed by the material is a pinhole.
    // Looking only at connected painted regions misses such defects.
    for (let p = 0; p < tint.length; p += 4) {
      if (tint[p + 3] || !sprite[p + 3]) continue
      if ([-1, 1, -size, size].every(step => tint[p + 4 * step + 3])) {
        assert.fail(`${name} has a paint gap at ${location(p)}`)
      }
    }
    assert.equal(regions.length, name === 'seated-assistant' ? 5 : name === 'mail-carrier' ? 4 : 1, name)
    assert.ok(Math.min(...regions) >= 10, name)
    const visible = components(material, 0, id)
    assert.ok(visible.length > 0 && Math.min(...visible) > 1, `${name} has missing or isolated paint`)
    for (let p = 0; p < tint.length; p += 4) {
      const opaque = sprite[p + 3]
      const paint = tint[p + 3]
      if (!opaque && (paint || lamp[p + 3] || window[p + 3])) assert.fail(`${name} spills at ${location(p)}`)
      if (paint) {
        assert.equal(paint, 255)
        assert.equal(tint[p], tint[p + 1])
        assert.equal(tint[p], tint[p + 2])
        assert.ok(tint[p] > 0)
      }
      if (material[p] !== id) continue
      assert.equal(paint, 255)
      assert.equal(material[p + 1], tint[p])
      assert.equal(material[p + 2], id)
      assert.equal(lamp[p + 3], light[p])
      assert.equal(window[p + 3], light[p + 1])
    }
  }
})

test('brass, glass, mail, parcels, skin and robot eyes are protected, including overlaps', () => {
  // Independent landmarks in the illustration, not inferred from the tint mask.
  const details = {
    'filing-cabinet': [[127, 73], [132, 77], [130, 65]],
    'mail-shelf': [[149, 81], [151, 120], [161, 63], [197, 84], [201, 84]],
    'compose-desk': [[81, 91], [71, 109]],
    'seated-assistant': [[95, 106], [89, 115], [87, 118], [88, 119]],
    'mail-carrier': [[89, 158], [76, 156], [73, 178]],
    'trash-can': [[214, 147]],
    'parcel-shelf': [[45, 123], [34, 147]],
  }
  for (const [id, points] of Object.entries(details)) {
    for (const [x, y] of points) {
      assert.equal(sample(material, x, y), 0, `${id} detail at ${x},${y}`)
      assert.equal(sample(material, x, y, 2), pieceIds[id])
    }
  }
  assert.equal(sample(material, 100, 104), pieceIds['seated-assistant'])
  assert.equal(sample(material, 76, 147), pieceIds['mail-carrier'])
  assert.equal(sample(material, 72, 165), pieceIds['mail-carrier'])
  for (const [x, y] of [[77, 166], [82, 163]]) {
    assert.equal(sample(material, x, y), pieceIds['mail-carrier'])
  }
  // The openings in the bow expose the current floor, even on a white tile.
  for (const x of [123, 124, 129, 130]) assert.equal(sample(material, x, 174), surfaces.floor)
  assert.equal(sample(material, 104, 121), pieceIds['assistant-chair'])
  assert.equal(components(material, 0, surfaces.windowPanes).length, 4)
  for (const id of Object.values(surfaces)) {
    assert.ok(Math.min(...components(material, 0, id)) > 1)
  }
})

// Deliberately stress opposite colours one material at a time. Verify every
// channel of every other pixel, including pixels completely hidden by props.
function compare(a, b, allowed, requireAll, name) {
  let affected = 0
  for (let p = 0; p < material.length; p += 4) {
    if (a[p + 3] !== b[p + 3]) assert.fail(`${name} changed alpha at ${location(p)}`)
    const changed = a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2]
    if (changed) {
      if (!allowed.includes(material[p])) assert.fail(`${name} leaked at ${location(p)}`)
      affected++
    } else if (requireAll && allowed.includes(material[p])) {
      assert.fail(`${name} missed ${location(p)}`)
    }
  }
  assert.ok(affected > 50, `${name} has too little coverage`)
}

const paints = {
  wallColor: [surfaces.wall],
  floorColor: [surfaces.floor, surfaces.floorEdge],
  accentColor: [surfaces.roofTrim, surfaces.baseboards, surfaces.windowFrame, surfaces.windowBars],
  ...Object.fromEntries(Object.entries(pieceIds).map(([name, id]) => [name, [id]])),
}

for (const windowView of Object.keys(windowViews)) {
  test(`all swatches and extreme colours stay on their materials in ${windowView}`, () => {
    const original = render({ windowView })
    for (const [name, ids] of Object.entries(paints)) {
      const painted = color => render({ windowView, ...(pieceIds[name]
        ? { furnitureColors: { [name]: color } } : { [name]: color }) })
      for (const color of Object.keys(roomColors)) {
        if (color !== 'original') compare(original, painted(color), ids, false, name + '/' + color)
      }
      compare(painted('#00ff00'), painted('#ff00ff'), ids, true, name)
      compare(painted('#000000'), painted('#ffffff'), ids, true, name)
    }
  })
}

test('dark paint keeps its brightness order across materials and lighting', () => {
  // Check greys and saturated primaries separately. Lifting every dark
  // channel based on the brightest one can make navy darker than black.
  for (const windowView of Object.keys(windowViews)) {
    for (const step of [0x010101, 0x010000, 0x000100, 0x000001]) {
      let previous
      for (const level of [0, 24, 48, 72, 96]) {
        const color = '#' + (level * step).toString(16).padStart(6, '0')
        const furnitureColors = Object.fromEntries(Object.keys(pieceIds).map(name => [name, color]))
        const frame = render({ windowView, wallColor: color, floorColor: color, accentColor: color, furnitureColors })
        const sums = new Float64Array(256)
        for (let p = 0; p < frame.length; p += 4) {
          sums[material[p]] += 0.35 * frame[p] + 0.53 * frame[p + 1] + 0.12 * frame[p + 2]
        }
        if (previous) {
          for (const [name, ids] of Object.entries(paints)) {
            const change = ids.reduce((sum, id) => sum + sums[id] - previous[id], 0)
            assert.ok(change > 0, `${name} darkened at ${color} in ${windowView}`)
          }
        }
        previous = sums
      }
    }
  }
})

test('standalone pieces show the complete object and match every visible pixel of the room', () => {
  const sheet = pixels('furniture/pieces')
  const { atlas } = layout
  // Transparent parts of the sheet should never hide a bad mask or pick ID.
  for (const [name, id] of Object.entries(pieceIds)) {
    const layers = pieceLayers(sheet, atlas, name)
    const { x, y, width, height } = atlas.frames[name]
    const body = pixels(`furniture/${props[name] ? 'decor' : 'sprites'}/${name}`)
    const tint = pixels('furniture/tints/' + name)
    const extras = Object.keys(props)
      .filter(prop => props[prop][0] === name && !pieceIds[prop])
      .map(prop => pixels('furniture/decor/' + prop))
    let hidden = 0
    for (let i = 0; i < size * size; i++) {
      const dx = i % size - x
      const dy = Math.floor(i / size) - y
      const p = 4 * i
      const decorated = extras.some(layer => layer[p + 3])
      const opaque = !!body[p + 3] || decorated
      if (dx < 0 || dx >= width || dy < 0 || dy >= height) {
        if (opaque) assert.fail(`${name} is clipped at ${location(p)}`)
        continue
      }
      const k = 4 * (dy * width + dx)
      assert.equal(layers.color[k + 3], opaque ? 255 : 0, name)
      assert.equal(layers.material[k + 2], opaque ? id : 0, name)
      assert.equal(layers.light[k + 3], opaque ? 255 : 0, name)
      // Check even the parts hidden in the assembled room. Attached props
      // must clear the underlying paint, including where the tones match.
      const painted = tint[p + 3] && !decorated
      assert.equal(layers.material[k], painted ? id : 0, name)
      assert.equal(layers.material[k + 1], painted ? tint[p] : 0, name)
      if (opaque && material[p + 2] !== id) hidden++
    }
    if (name === 'seated-assistant' || name === 'assistant-chair' || name === 'compose-desk') {
      assert.ok(hidden > 5, `${name} lost its obscured parts`)
    }
    for (const windowView of Object.keys(windowViews)) {
      const appearance = { ...defaultAppearance, windowView, furnitureColors: { [name]: '#6baeb1' } }
      const full = render(appearance)
      const single = paintRoom(layers, appearance)
      for (let i = 0; i < width * height; i++) {
        const p = index(x + i % width, y + Math.floor(i / width))
        if (material[p + 2] !== id) continue
        for (let c = 0; c < 4; c++) {
          if (single[4 * i + c] !== full[p + c]) assert.fail(`${name} disagrees at ${location(p)}`)
        }
      }
    }
  }
})

test('changing only the finish never substitutes a different base color', () => {
  const originalTone = new Uint8Array(material.length)
  for (let p = 0; p < material.length; p += 4) originalTone[p] = material[p + 1]
  for (const windowView of Object.keys(windowViews)) {
    const original = render({ windowView })
    const fromTextures = paintRoom(scene, { ...defaultAppearance, windowView }, {
      floor: originalTone, wall: originalTone, frame: originalTone, trim: originalTone,
      sky: windowView === 'original' ? undefined : pixels('appearance/' + windowView),
    })
    assert.deepEqual(fromTextures, original, windowView)
  }
})

const surfaceFinishes = {
  wallFinish: [wallFinishes, [surfaces.wall]],
  floorFinish: [floorFinishes, [surfaces.floor, surfaces.floorEdge]],
  trimFinish: [trimFinishes, [surfaces.baseboards, surfaces.roofTrim]],
  frameFinish: [trimFinishes, [surfaces.windowFrame, surfaces.windowBars]],
}

test('finish textures cover precisely their surfaces even under the furniture', () => {
  const finishes = { ...surfaceFinishes, windowView: [windowViews, [surfaces.windowPanes]] }
  const surface = pixels('appearance/surface-map')
  for (const [field, [options, ids]] of Object.entries(finishes)) {
    for (const value of Object.keys(options)) {
      if (value === 'original') continue
      const choice = { ...defaultAppearance, [field]: value }
      const name = Object.values(finishNames(choice)).find(n => n !== 'original')
      const tex = pixels('appearance/' + name)
      for (let p = 0; p < tex.length; p += 4) {
        if (!!tex[p + 3] !== ids.includes(surface[p])) assert.fail(`${name} mismatch at ${location(p)}`)
      }
      if (field !== 'windowView') compare(render(), render(choice), ids, false, name)
    }
  }
})

test('every finish combination matches its individual surfaces in each light', () => {
  const fields = surfaceFinishes
  let combinations = [{}]
  for (const [field, [options]] of Object.entries(fields)) {
    combinations = combinations.flatMap(combo => Object.keys(options).map(value => ({ ...combo, [field]: value })))
  }
  const colors = {
    wallColor: 'sage', floorColor: '#833930', accentColor: '#f6c98b',
    furnitureColors: { 'mail-shelf': 'slate', 'seated-assistant': '#61b6c1', 'mail-carrier': 'rose' },
  }
  for (const windowView of Object.keys(windowViews)) {
    // Compare all four channels in one operation, including alpha.
    const renderWords = changes => new Uint32Array(render({ ...colors, windowView, ...changes }).buffer)
    const unchanged = renderWords({})
    const single = {}
    for (const [field, [options]] of Object.entries(fields)) {
      single[field] = Object.fromEntries(Object.keys(options).map(value => [value, renderWords({ [field]: value })]))
    }
    for (const combo of combinations) {
      const actual = renderWords(combo)
      const expected = Array(256).fill(unchanged)
      for (const [field, value] of Object.entries(combo)) {
        for (const id of fields[field][1]) expected[id] = single[field][value]
      }
      for (let i = 0; i < actual.length; i++) {
        if (actual[i] !== expected[material[i * 4]][i]) {
          assert.fail(`${windowView} ${JSON.stringify(combo)} at ${location(i * 4)}`)
        }
      }
    }
  }
})

test('settings reject invalid colours and finishes while retaining existing v1 choices', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let item = JSON.stringify({ wallColor: '#abcdef', accentColor: 'constructor', floorFinish: 'stone-tile',
    windowView: 'bogus', furnitureColors: { 'compose-desk': 'sage', 'mail-carrier': '#00CC99',
      'seated-assistant': '#123xyz', 'trash-can': 'original', extra: 'rose' } })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => item,
    setItem: (key, value) => { assert.equal(key, 'mini-mailroom.room-appearance.v1'); item = value },
  } })
  try {
    assert.deepEqual(readRoomAppearance(), { ...defaultAppearance, wallColor: '#abcdef', floorFinish: 'stone-tile',
      furnitureColors: { 'compose-desk': 'sage', 'mail-carrier': '#00CC99' } })
    saveRoomAppearance({ ...defaultAppearance, showLabels: false })
    assert.equal(readRoomAppearance().showLabels, false)
    saveRoomAppearance(defaultAppearance)
    assert.deepEqual(readRoomAppearance(), defaultAppearance)
    item = '{'
    assert.deepEqual(readRoomAppearance(), defaultAppearance)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  }
})

test('furniture fits the floor, props sit on their supports, and shadows follow the feet', () => {
  const footprints = Object.entries(pieces).filter(([name]) => name !== 'wall-shelf')
  for (const [name, [u, v, w, d]] of footprints) {
    assert.ok(u >= 0 && v >= 0 && u + w <= grid.span && v + d <= grid.span, name)
    for (const [other, [a, b, width, depth]] of footprints) {
      if (name === other) continue
      assert.ok(u >= a + width || v >= b + depth || u + w <= a || v + d <= b, `${name} overlaps ${other}`)
    }
    const shadow = pixels('furniture/floor-shadows')
    const inset = name === 'outgoing-cart' ? 2 : name === 'assistant-chair' ? 1.5 : 1
    const contacts = [[u + inset, v + d - inset], [u + w - inset, v + d - inset]]
    if (name === 'trash-can') {
      // At the centre column the visible bottom is the front of the ellipse.
      // Check the actual rim contact, not the centre hidden behind the bin.
      const front = Math.round(w * 0.42 / Math.SQRT2)
      contacts.splice(0, 2, [u + w / 2 + front, v + d / 2 + front])
    } else if (name === 'compose-desk') {
      // The desktop overhangs the pedestal by one unit on either side.
      contacts.splice(0, 2, [u + 2, v + d - 2], [u + w - 2, v + d - 2])
      for (const [x, y, width, depth] of deskParts(pieces[name]).legs) {
        contacts.push([x + width / 2, y + depth / 2])
      }
    } else {
      contacts.push([u + w - inset, v + inset])
    }
    for (const [a, b] of contacts) {
      assert.deepEqual(ground(...project(a, b)), [a, b])
      const [x, y] = project(a, b).map(Math.floor)
      assert.ok(sample(shadow, x, y, 3) >= 160, name)
      const sprite = pixels('furniture/sprites/' + name)
      let bottom = y + 6
      while (bottom > y - 5 && !sample(sprite, x, bottom, 3)) bottom--
      assert.ok(Math.abs(bottom - y) <= 1, `${name} is off the floor at ${x},${y}`)
    }
  }
  for (const [name, [support, du, dv]] of Object.entries(props)) {
    if (!support) continue
    const [, , w, d] = pieces[support]
    assert.ok(du >= 0 && du < w && dv >= 0 && dv < d)
    const [x, y] = anchor(name)
    assert.ok(sample(pixels('furniture/sprites/' + support), x, y, 3), name)
  }
})

test('footwear, parcels and other props stay inside their supports', () => {
  const surface = pixels('appearance/surface-map')
  for (const [name, [support]] of Object.entries(props)) {
    const prop = pixels('furniture/decor/' + name)
    const base = support && pixels('furniture/sprites/' + support)
    const shadow = !support && pixels('furniture/decor/shadows/' + name)
    const [, foot] = anchor(name)
    let contacts = 0
    for (let x = 0; x < size; x++) {
      let bottom = -1
      for (let y = 0; y < size; y++) {
        const p = index(x, y)
        if (!prop[p + 3]) continue
        if (!surface[p] || surface[p] === surfaces.floorEdge) {
          assert.fail(`${name} extends past the room at ${location(p)}`)
        }
        bottom = y
      }
      if (bottom < 0) continue
      const p = index(x, bottom)
      if (shadow) {
        // Ignore the shoulder bag. Its lowest row is above the shoes.
        if (name === 'mail-carrier' && bottom < foot - 2) continue
        assert.equal(surface[p], surfaces.floor, name)
        assert.ok(shadow[p + 3] > 90, `${name} missing contact at ${location(p)}`)
        contacts++
      } else if (name.endsWith('-parcels') || name === 'desk-tray' || name === 'bin-litter') {
        // A broad, rigid base needs support across the full visible width.
        assert.ok(base[p + 3], `${name} overhangs at ${location(p)}`)
      }
    }
    if (shadow) assert.ok(contacts >= 10, name)
  }
})

test('light and shadow stay on their receiving planes and have soft edges', () => {
  const surface = pixels('appearance/surface-map')
  for (const [name, count] of [
    ['appearance/window-floor', 4], ['appearance/lamp-walls', 1],
    ['furniture/decor/shadows/floor-parcels', 3], ['furniture/decor/shadows/mail-carrier', 1],
    ['furniture/floor-shadows', null],
  ]) {
    const map = pixels(name)
    const wall = name === 'appearance/lamp-walls'
    if (count) {
      const cores = components(map.map(value => value > 160 ? 255 : 0), 3, 255)
      assert.equal(cores.length, count, name)
      assert.ok(Math.min(...cores) > 5, name)
    }
    for (let p = 0; p < map.length; p += 4) {
      const alpha = map[p + 3]
      if (!alpha) continue
      const receiver = surface[p]
      if (wall) assert.ok([surfaces.wall, ...paints.accentColor].includes(receiver), name)
      else assert.equal(receiver, surfaces.floor, name)
      for (const step of [-4, 4, -size * 4, size * 4]) {
        if (surface[p + step] !== receiver) continue
        // Hard object boundaries are intentional. A half-strength jump in
        // one pixel of an uninterrupted surface indicates a missing blur.
        if (Math.abs(alpha - map[p + step + 3]) > (wall ? 24 : 127)) {
          assert.fail(`${name} has an abrupt edge at ${location(p)}`)
        }
      }
    }
  }
})

test('the window projection follows the pane dividers and the occupied desk', () => {
  const beam = pixels('appearance/window-floor')
  // A ray travelling one unit down travels 0.8 across and 0.16 towards
  // the back corner. Sample the floor after the penumbra pass.
  function fromWindow(v, z) {
    const [x, y] = project(z * 0.8, v - z * 0.16).map(Math.floor)
    return sample(beam, x, y, 3)
  }
  assert.ok(fromWindow(37, 55) > 225)
  assert.ok(fromWindow(37, 69) > 225)
  assert.ok(fromWindow(45, 75) > 205)
  assert.ok(fromWindow(37, 62) < 145, 'horizontal bar')
  assert.ok(fromWindow(42, 69) < 155, 'vertical bar')
  assert.ok(fromWindow(34, 52) > 170, 'clear of the desk')
  assert.ok(fromWindow(38, 52) < 105, 'desk')
  assert.ok(fromWindow(49, 67) < 80, 'assistant')
  assert.ok(fromWindow(33, 79) < 35, 'arch')
})

test('day and night retain penumbrae, warm lamp light and projected window light', () => {
  const day = render({ windowView: 'daylight' })
  const night = render({ windowView: 'moonlit' })
  const sums = new Map()
  let beams = 0
  let halfShadows = 0
  let warm = 0
  for (let p = 0; p < material.length; p += 4) {
    const id = material[p]
    if (!id || id === surfaces.windowPanes) continue
    const brighter = (day[p] + day[p + 1] + day[p + 2]) - (night[p] + night[p + 1] + night[p + 2])
    sums.set(id, (sums.get(id) ?? 0) + brighter)
    if (id === surfaces.floor && light[p + 1] > 160) {
      assert.ok(day[p] > day[p + 2] && night[p + 2] > night[p])
      beams++
    }
    if (id === surfaces.floor && light[p + 2] > 25 && light[p + 2] < 160) halfShadows++
    if (id === surfaces.wall && light[p] > 120 && night[p] > night[p + 2]) warm++
  }
  assert.ok(beams > 160 && halfShadows > 800 && warm > 100, [beams, halfShadows, warm].join(', '))
  for (const [id, diff] of sums) assert.ok(diff > 0, `Daylight failed to reach ${id}`)
})

test('mailbox hotspots contain their visible sprites and exclude adjacent stations', () => {
  for (const [key, path] of Object.entries(stationOutlines(images['furniture/scene-material']))) {
    const ids = stationPieces[key].map(name => pieceIds[name])
    const stations = Object.values(stationPieces).flat().map(name => pieceIds[name])
    for (let y = 0; y < size; y++) {
      const edges = new Set()
      path.forEach(([x, a], i) => {
        const b = path[(i + 1) % path.length][1]
        if (y >= Math.min(a, b) && y < Math.max(a, b)) edges.add(x)
      })
      let inside = false
      for (let x = 0; x < size; x++) {
        if (edges.has(x)) inside = !inside
        const picked = sample(material, x, y, 2)
        if (stations.includes(picked) && inside !== ids.includes(picked)) {
          assert.fail(`${key} incorrectly covers ${x},${y}`)
        }
      }
    }
  }
})
