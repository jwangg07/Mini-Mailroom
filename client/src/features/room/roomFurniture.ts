// Paint in this order so the cabinet, shelf, desk, and chair edges overlap
// the same way as in the room artwork.
export const furnitureChoices = {
  'filing-cabinet': 'Filing cabinet',
  'mail-shelf': 'Mail shelf',
  'wall-shelf': 'Wall shelf',
  'parcel-shelf': 'Parcel shelf',
  'compose-desk': 'Compose desk',
  'assistant-chair': 'Assistant chair',
  'trash-can': 'Trash can',
  'outgoing-cart': 'Outgoing cart',
} as const

export type FurnitureId = keyof typeof furnitureChoices

export const furnitureIds = Object.keys(furnitureChoices) as FurnitureId[]
