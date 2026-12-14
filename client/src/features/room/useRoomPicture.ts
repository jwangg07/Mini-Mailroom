import { useEffect, useReducer, useState } from 'react'
import { pieceFrame, roomFrame } from './drawRoomAppearance'
import { isOriginalAppearance } from './roomAppearance'
import type { RoomAppearance } from './roomAppearance'
import type { PieceId } from './roomFurniture'

// Keep the last complete picture while fetching a finish. Ignore late replies
// after a newer selection or a reset.
export function useRoomPicture(appearance: RoomAppearance, piece?: PieceId, live = false) {
  const [attempt, retry] = useReducer(n => n + 1, 0)
  const [missingStill, setMissingStill] = useState(false)
  const [result, setResult] = useState<ImageData | 'failed'>()
  const needsRender = !!piece || missingStill || !isOriginalAppearance(appearance)

  if (!needsRender && result !== undefined) setResult(undefined)

  useEffect(() => {
    if (!needsRender) return
    let current = true
    const frame = piece ? pieceFrame(appearance, piece) : roomFrame(appearance, live)
    void frame.then(
      pixels => { if (current) setResult(pixels) },
      () => { if (current) setResult('failed') },
    )
    return () => { current = false }
  }, [appearance, live, piece, needsRender, attempt])

  return {
    live, piece,
    image: needsRender && result !== 'failed' ? result : undefined,
    failed: needsRender && result === 'failed',
    onMissingStill: () => setMissingStill(true),
    attempt,
    retry,
  }
}

export type RoomPicture = ReturnType<typeof useRoomPicture>
