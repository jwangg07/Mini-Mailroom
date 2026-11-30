import { useEffect, useRef, useState } from 'react'
import { drawStationOutline, pointPercent, roomLayout, scenePolygon, stationOrder, stations } from './roomLayout'
import type { Station } from './roomLayout'

type RoomSceneProps = {
  active: Station | null
  onToggle: (station: Station) => void
  registerButton: (station: Station, button: HTMLButtonElement | null) => void
}

export default function RoomScene({ active, onToggle, registerButton }: RoomSceneProps) {
  const [hover, setHover] = useState<Station | null>(null)
  const [focused, setFocused] = useState<Station | null>(null)
  const outline = useRef<HTMLCanvasElement>(null)
  const highlighted = focused ?? hover ?? active

  useEffect(() => {
    if (outline.current) drawStationOutline(outline.current, active, hover, focused)
  }, [active, hover, focused])

  return (
    <div className="room-stage" role="group" aria-label="Mailroom furniture">
      <div className="room-scene">
        <img
          className="room-art"
          src={roomLayout.image}
          style={{ clipPath: scenePolygon(roomLayout.silhouette) }}
          width={roomLayout.pixelSize}
          height={roomLayout.pixelSize}
          alt=""
          draggable={false}
        />
        <canvas
          className="room-outlines"
          ref={outline}
          width={roomLayout.pixelSize}
          height={roomLayout.pixelSize}
          aria-hidden="true"
        />
        {stationOrder.map((station) => (
          <button
            key={station}
            ref={(button) => registerButton(station, button)}
            type="button"
            className="room-hotspot"
            style={{ clipPath: scenePolygon(stations[station].outline) }}
            aria-label={stations[station].label}
            aria-controls={station === 'assistant' ? 'room-assistant-dialogue' : 'room-mail-panel'}
            aria-expanded={active === station}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'touch') setHover(station)
            }}
            onPointerLeave={() => setHover((current) => current === station ? null : current)}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) setFocused(station)
            }}
            onBlur={() => setFocused(null)}
            onClick={() => onToggle(station)}
          />
        ))}
        {highlighted && (
          <div
            className="room-furniture-label"
            data-active={highlighted === active}
            style={{
              left: pointPercent(stations[highlighted].labelAnchor[0]),
              top: pointPercent(stations[highlighted].labelAnchor[1]),
            }}
            aria-hidden="true"
          >
            {highlighted === 'assistant' && active === 'assistant' ? 'Assistant' : stations[highlighted].label}
          </div>
        )}
      </div>
    </div>
  )
}
