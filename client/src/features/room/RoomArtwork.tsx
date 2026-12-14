import { useLayoutEffect, useRef } from 'react'
import liveRoom from './assets/furniture/live-room.png'
import { roomLayout } from './roomLayout'
import type { RoomPicture } from './useRoomPicture'

type Props = {
  picture: RoomPicture
  selectionFailed?: boolean
  portrait?: boolean
}

export default function RoomArtwork({ picture, selectionFailed, portrait }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { image, piece, failed, retry, onMissingStill } = picture
  const size = roomLayout.pixelSize

  useLayoutEffect(() => {
    if (image) canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [image])

  return (
    <>
      {image ? (
        <canvas className={piece ? 'room-piece-art' : 'room-art'} ref={canvas}
          width={image.width} height={image.height} aria-hidden="true" />
      ) : piece ? (
        !failed && <span className="room-piece-art" aria-hidden="true" />
      ) : (
        <img className="room-art" src={picture.live ? liveRoom : roomLayout.image} width={size} height={size}
          alt="" draggable={false} onError={onMissingStill} />
      )}
      {!portrait && (failed || selectionFailed) && (
        <div className="room-art-error" role="alert">
          {piece ? 'Piece unavailable' : failed ? 'Room unavailable' : 'Picker unavailable'}
          <button type="button" onClick={event => {
            event.stopPropagation()
            retry()
          }}>Retry</button>
        </div>
      )}
    </>
  )
}
