import { pieces } from './roomFurniture.ts'
import type { PieceId } from './roomFurniture.ts'

export const roomColors = {
  original: { label: 'Original', rgb: null },
  linen: { label: 'Linen', rgb: [213, 194, 160] },
  honey: { label: 'Honey', rgb: [197, 149, 84] },
  clay: { label: 'Clay', rgb: [186, 102, 72] },
  rose: { label: 'Rose', rgb: [167, 105, 126] },
  sage: { label: 'Sage', rgb: [129, 153, 115] },
  slate: { label: 'Slate', rgb: [102, 128, 158] },
  walnut: { label: 'Walnut', rgb: [115, 79, 63] },
} as const

export const wallFinishes = {
  original: 'Original',
  'smooth-plaster': 'Smooth plaster',
  'painted-brick': 'Painted brick',
  'wood-paneling': 'Wood paneling',
} as const

export const floorFinishes = {
  original: 'Original',
  'wood-planks': 'Wood planks',
  'stone-tile': 'Stone tile',
  'solid-painted': 'Solid painted',
} as const

export const trimFinishes = {
  original: 'Original',
  painted: 'Painted',
  'stained-wood': 'Stained wood',
} as const

export const windowViews = {
  original: 'Original',
  daylight: 'Daylight',
  moonlit: 'Moonlit',
} as const

export type Color = readonly [number, number, number]
export type Swatch = keyof typeof roomColors
export type RoomColor = Swatch | `#${string}`

export function isRoomColor(value: unknown): value is RoomColor {
  return typeof value === 'string' && (Object.hasOwn(roomColors, value) || /^#[0-9a-f]{6}$/i.test(value))
}

export function colorRgb(color: RoomColor): Color | null {
  if (!color.startsWith('#')) return roomColors[color as Swatch].rgb
  const value = parseInt(color.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255]
}

const finishes = { wallFinish: wallFinishes, floorFinish: floorFinishes,
  trimFinish: trimFinishes, frameFinish: trimFinishes, windowView: windowViews }
const paint = ['wallColor', 'floorColor', 'accentColor'] as const
type Finishes = { [Field in keyof typeof finishes]: keyof typeof finishes[Field] }

export type RoomAppearance = Finishes & Record<typeof paint[number], RoomColor> & {
  showLabels: boolean
  furnitureColors: Partial<Record<PieceId, RoomColor>>
}

const storageKey = 'mini-mailroom.room-appearance.v1'
export const defaultAppearance: RoomAppearance = {
  wallColor: 'original',
  wallFinish: 'original',
  floorColor: 'original',
  floorFinish: 'original',
  accentColor: 'original',
  trimFinish: 'original',
  frameFinish: 'original',
  windowView: 'original',
  showLabels: true,
  furnitureColors: {},
}

const fields = Object.keys(finishes) as (keyof Finishes)[]

export function readRoomAppearance(): RoomAppearance {
  const appearance: RoomAppearance = { ...defaultAppearance, furnitureColors: {} }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!saved || typeof saved !== 'object') return appearance
    for (const field of fields) {
      const value: unknown = Reflect.get(saved, field)
      if (typeof value === 'string' && Object.hasOwn(finishes[field], value)) {
        Reflect.set(appearance, field, value)
      }
    }
    for (const field of paint) {
      const value: unknown = Reflect.get(saved, field)
      if (isRoomColor(value)) appearance[field] = value
    }
    const showLabels: unknown = Reflect.get(saved, 'showLabels')
    if (typeof showLabels === 'boolean') appearance.showLabels = showLabels
    const colors: unknown = Reflect.get(saved, 'furnitureColors')
    if (colors && typeof colors === 'object') {
      for (const id of pieces) {
        const color: unknown = Reflect.get(colors, id)
        if (isRoomColor(color) && color !== 'original') appearance.furnitureColors[id] = color
      }
    }
  } catch {
    // The original appearance is also the fallback for disabled storage.
  }
  return appearance
}

export function saveRoomAppearance(appearance: RoomAppearance) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(appearance))
  } catch {
    // The room can still be customized for the current visit.
  }
}

export function isOriginalAppearance(appearance: RoomAppearance) {
  return [...fields, ...paint].every(field => appearance[field] === defaultAppearance[field])
    && Object.values(appearance.furnitureColors).every(color => color === 'original')
}
