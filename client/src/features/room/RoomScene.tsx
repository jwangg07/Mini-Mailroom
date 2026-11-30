import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { drawStationOutline, pointPercent, roomLayout, scenePolygon, stationOrder, stations } from './roomLayout'
import type { Station } from './roomLayout'

type RoomSceneProps = {
  active: Station | null
  zoom: number
  onToggle: (station: Station) => void
  registerButton: (station: Station, button: HTMLButtonElement | null) => void
}

export default function RoomScene({ active, zoom, onToggle, registerButton }: RoomSceneProps) {
  const [hover, setHover] = useState<Station | null>(null)
  const [focused, setFocused] = useState<Station | null>(null)
  const outline = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const highlighted = focused ?? hover ?? active

  useEffect(() => {
    if (outline.current) drawStationOutline(outline.current, active, hover, focused)
  }, [active, hover, focused])

  useLayoutEffect(() => {
    const viewport = stage.current
    if (!viewport) return
    const center = () => {
      viewport.scrollTo(
        (viewport.scrollWidth - viewport.clientWidth) / 2,
        (viewport.scrollHeight - viewport.clientHeight) / 2,
      )
    }
    center()
    if (zoom <= 1) return
    // Opening a side panel changes the viewport size without changing the zoom step.
    const observer = new ResizeObserver(center)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [zoom])

  return (
    <div className="room-stage" ref={stage} role="group" aria-label="Mailroom furniture">
      <div className="room-stage-content" style={{ '--room-zoom': zoom } as CSSProperties}>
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
              className="room-station"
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
                event.currentTarget.querySelector('.room-furniture-label')?.scrollIntoView({
                  block: 'nearest', inline: 'nearest',
                })
              }}
              onBlur={() => setFocused(null)}
              onClick={() => onToggle(station)}
            >
              <span className="room-hotspot" style={{ clipPath: scenePolygon(stations[station].outline) }} />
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
