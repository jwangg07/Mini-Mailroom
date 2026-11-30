import { useEffect, useRef } from 'react'
import { renderRoomAppearance } from './drawRoomAppearance'
import { isOriginalAppearance } from './roomAppearance'
import type { RoomAppearance } from './roomAppearance'
import { roomLayout, scenePolygon } from './roomLayout'

const artworkStyle = { clipPath: scenePolygon(roomLayout.silhouette) }

export default function RoomArtwork({ appearance }: { appearance: RoomAppearance }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const customized = !isOriginalAppearance(appearance)
  const size = roomLayout.pixelSize

  useEffect(() => {
    if (!customized) return
    const context = canvas.current?.getContext('2d')
    if (!context) return
    let current = true
    void renderRoomAppearance(appearance).then((pixels) => {
      if (current) context.putImageData(pixels, 0, 0)
    }).catch(() => {
      if (current) context.clearRect(0, 0, size, size)
    })
    return () => { current = false }
  }, [appearance, customized, size])

  return (
    <>
      <img
        className="room-art"
        src={roomLayout.image}
        style={artworkStyle}
        width={size}
        height={size}
        alt=""
        draggable={false}
      />
      {customized && (
        <canvas
          className="room-art"
          ref={canvas}
          style={artworkStyle}
          width={size}
          height={size}
          aria-hidden="true"
        />
      )}
    </>
  )
}
