import { stationPieces, pieceIds, roomSize } from '../../src/features/room/roomFurniture.ts'

// Walk clockwise around the visible sprite. Only the outside loop becomes
// a hit target, so gaps like the space between chair legs are easy to click.
function outline(material, pieces) {
  const ids = new Set(pieces.map(name => pieceIds[name]))
  const width = roomSize + 1
  const steps = [1, width, -1, -width]
  const edges = new Uint8Array(width * width)
  const inside = i => ids.has(material.data[i * 4 + 2])
  for (let i = 0; i < roomSize * roomSize; i++) {
    if (!inside(i)) continue
    const v = i + Math.floor(i / roomSize)
    if (!inside(i - roomSize)) edges[v] |= 1
    if (!inside(i + 1)) edges[v + 1] |= 2
    if (!inside(i + roomSize)) edges[v + width + 1] |= 4
    if (!inside(i - 1)) edges[v + width] |= 8
  }

  const start = edges.findIndex(mask => mask & 1)
  if (start < 0) throw new Error(`No visible pixels for ${pieces}`)
  let v = start
  let dir = 0
  const path = [[v % width, Math.floor(v / width)]]
  do {
    edges[v] &= ~(1 << dir)
    v += steps[dir]
    if (v === start) break
    const next = [(dir + 1) % 4, dir, (dir + 3) % 4].find(d => edges[v] & (1 << d))
    if (next === undefined) throw new Error(`Broken contour for ${pieces}`)
    if (next !== dir) path.push([v % width, Math.floor(v / width)])
    dir = next
  } while (v !== start)
  return path
}

export function stationOutlines(material) {
  return Object.fromEntries(Object.entries(stationPieces).map(([key, pieces]) => [key, outline(material, pieces)]))
}
