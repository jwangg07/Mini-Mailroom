import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import RoomCharacter from './RoomCharacter'
import RoomArtwork from './RoomArtwork'
import type { RoomPicture } from './useRoomPicture'
import { drawStationOutline, hotspots, pointPercent, roomLayout, stations } from './roomLayout'
import type { Station } from './roomLayout'

type RoomSceneProps = {
  active: Station | null
  task: { station: Station } | null
  sheet: string
  picture: RoomPicture
  showLabels: boolean
  zoomStep: number
  onToggle: (station: Station) => void
  registerButton: (station: Station, button: HTMLButtonElement | null) => void
}

export default function RoomScene({ active, task, sheet, picture, showLabels, zoomStep, onToggle, registerButton }: RoomSceneProps) {
  const [hover, setHover] = useState<Station | null>(null)
  const [focused, setFocused] = useState<Station | null>(null)
  const outline = useRef<HTMLCanvasElement>(null)
  const highlighted = focused ?? hover ?? active

  useEffect(() => {
    if (outline.current) drawStationOutline(outline.current, active, hover, focused)
  }, [active, hover, focused])

  return (
    <div className="room-stage" role="group" aria-label="Mailroom furniture">
      <div className="room-stage-content" style={{ '--zoom-step': zoomStep } as CSSProperties}>
        <div className="room-scene" data-labels={showLabels}>
          <RoomArtwork picture={picture} />
          <canvas
            className="room-outlines"
            ref={outline}
            width={roomLayout.pixelSize}
            height={roomLayout.pixelSize}
            aria-hidden="true"
          />
          {hotspots.map(({ station, clipPath }) => (
            <button
              key={station}
              ref={(button) => registerButton(station, button)}
              type="button"
              className="room-station"
              aria-label={station === 'assistant' ? `${stations[station].label}, mail assistant` : undefined}
              aria-controls={station === 'assistant' ? 'room-assistant-dialogue' : 'room-mail-panel'}
              aria-haspopup={station === 'assistant' ? 'dialog' : undefined}
              aria-expanded={active === station}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'touch') setHover(station)
              }}
              onPointerLeave={() => setHover((current) => current === station ? null : current)}
              onFocus={(event) => {
                if (!event.currentTarget.matches(':focus-visible')) return
                setFocused(station)
              }}
              onBlur={() => setFocused(null)}
              onClick={() => onToggle(station)}
            >
              <span className="room-hotspot" style={{ clipPath }} />
              {station === 'assistant' && <RoomCharacter task={task} sheet={sheet} />}
              <span
                className="room-furniture-label"
                data-active={active === station}
                data-highlighted={highlighted === station}
                style={{
                  left: pointPercent(stations[station].labelAnchor[0]),
                  top: pointPercent(stations[station].labelAnchor[1]),
                }}
              >
                {stations[station].label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
