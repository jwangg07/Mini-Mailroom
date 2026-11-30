import { furnitureIds } from './roomFurniture'
import type { FurnitureId } from './roomFurniture'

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

export type RoomColor = keyof typeof roomColors

const appearanceOptions = {
  wallColor: roomColors,
  wallFinish: wallFinishes,
  floorColor: roomColors,
  floorFinish: floorFinishes,
  accentColor: roomColors,
  trimFinish: trimFinishes,
  frameFinish: trimFinishes,
  windowView: windowViews,
}

type RoomMaterials = {
  [Field in keyof typeof appearanceOptions]: keyof typeof appearanceOptions[Field]
}

export type RoomAppearance = RoomMaterials & {
  furnitureColors: Partial<Record<FurnitureId, RoomColor>>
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
  furnitureColors: {},
}

const fields = Object.keys(appearanceOptions) as (keyof RoomMaterials)[]

export function readRoomAppearance(): RoomAppearance {
  const appearance: RoomAppearance = { ...defaultAppearance, furnitureColors: {} }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!saved || typeof saved !== 'object') return appearance
    for (const field of fields) {
      const value = Reflect.get(saved, field)
      if (typeof value === 'string' && Object.hasOwn(appearanceOptions[field], value)) {
        Reflect.set(appearance, field, value)
      }
    }
    const colors: unknown = Reflect.get(saved, 'furnitureColors')
    if (colors && typeof colors === 'object') {
      for (const id of furnitureIds) {
        const color: unknown = Reflect.get(colors, id)
        if (typeof color === 'string' && color !== 'original' && Object.hasOwn(roomColors, color)) {
          appearance.furnitureColors[id] = color as RoomColor
        }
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
  return fields.every((field) => appearance[field] === defaultAppearance[field])
    && Object.values(appearance.furnitureColors).every((color) => color === 'original')
}
