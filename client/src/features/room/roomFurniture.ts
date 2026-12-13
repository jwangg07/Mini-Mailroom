export const roomSize = 250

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

export const characterChoices = {
  'mail-carrier': 'Carrier uniform',
  'seated-assistant': 'Assistant shell',
} as const

export const paintChoices = { ...furnitureChoices, ...characterChoices }
export type FurnitureId = keyof typeof furnitureChoices
export type PieceId = keyof typeof paintChoices

// Stable red-channel IDs shared by the exporter, renderer and preview picker.
// Zero means protected artwork (e.g. mail), or empty space outside the room.
export const pieceIds = {
  'filing-cabinet': 1, 'mail-shelf': 2, 'wall-shelf': 3, 'parcel-shelf': 4,
  'compose-desk': 5, 'assistant-chair': 6, 'trash-can': 7, 'outgoing-cart': 8,
  'mail-carrier': 9, 'seated-assistant': 10,
} as const satisfies Record<PieceId, number>

export const surfaces = {
  wall: 32, floor: 64, floorEdge: 96, roofTrim: 128, baseboards: 160,
  windowFrame: 192, windowBars: 208, windowPanes: 224,
} as const

export const stationPieces = {
  inbox: ['mail-shelf'],
  compose: ['compose-desk'],
  organizer: ['filing-cabinet'],
  sent: ['outgoing-cart'],
  trash: ['trash-can'],
  assistant: ['assistant-chair', 'seated-assistant'],
} as const satisfies Record<string, readonly PieceId[]>

export const pieces = Object.keys(paintChoices) as PieceId[]
