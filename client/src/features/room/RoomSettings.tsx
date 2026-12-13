import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { downloadRoom, loadSelectionMap } from './drawRoomAppearance'
import RoomArtwork from './RoomArtwork'
import RoomDialog from './RoomDialog'
import { colorRgb, defaultAppearance, floorFinishes, isRoomColor, roomColors, trimFinishes, wallFinishes, windowViews } from './roomAppearance'
import type { RoomAppearance, RoomColor, Swatch } from './roomAppearance'
import { characterChoices, furnitureChoices, paintChoices, pieceIds, pieces, surfaces } from './roomFurniture'
import type { PieceId } from './roomFurniture'
import { roomLayout } from './roomLayout'
import { useRoomPicture } from './useRoomPicture'
import type { RoomPicture } from './useRoomPicture'
import './roomSettings.css'

const roomChoices = { wallColor: 'Walls', floorColor: 'Floor', accentColor: 'Trim & frame' }
const targets = { ...roomChoices, ...paintChoices }
type Target = keyof typeof targets
const groups = { Room: roomChoices, Furniture: furnitureChoices, Characters: characterChoices }

// The original uses different stains, fabrics and enamels. Start a custom
// colour at the appropriate material instead of resetting it to black.
const originals: Record<Target, string> = {
  wallColor: '#c77d75', floorColor: '#bb481e', accentColor: '#65712b',
  'filing-cabinet': '#236c30', 'mail-shelf': '#b43e1d', 'wall-shelf': '#a3361e',
  'parcel-shelf': '#899c16', 'compose-desk': '#cd4d20', 'assistant-chair': '#94321d',
  'trash-can': '#7d9013', 'outgoing-cart': '#899c16',
  'mail-carrier': '#1144c2', 'seated-assistant': '#f6bc89',
}

function isPiece(target: Target): target is PieceId {
  return Object.hasOwn(paintChoices, target)
}

function selectedColor(appearance: RoomAppearance, target: Target) {
  return isPiece(target) ? appearance.furnitureColors[target] ?? 'original' : appearance[target]
}

function hex(target: Target, color: RoomColor) {
  const rgb = colorRgb(color)
  return rgb ? '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('') : originals[target]
}

function ColorSwatches({ target, value, onChange }: {
  target: Target
  value: RoomColor
  onChange: (color: RoomColor) => void
}) {
  const [draft, setDraft] = useState<string>()
  const custom = value.startsWith('#')
  const current = hex(target, value)
  return (
    <fieldset className="room-colors" aria-label={targets[target]}>
      <legend>
        <span className="room-color-caption">
          {targets[target]}
          {!custom && <span>{roomColors[value as Swatch].label}</span>}
          <input
            type="text" aria-label="Hex color" placeholder="#RRGGBB" spellCheck={false}
            title="Enter six hex digits, with or without #" pattern="#?[0-9a-fA-F]{6}"
            autoComplete="off" value={draft ?? (value === 'original' ? '' : current.toUpperCase())}
            onFocus={event => event.currentTarget.select()}
            onChange={event => {
              const text = event.target.value.trim()
              setDraft(text)
              const color = (text.startsWith('#') ? text : '#' + text).toLowerCase()
              if (isRoomColor(color)) onChange(color)
            }}
            onBlur={() => setDraft(undefined)}
            onKeyDown={event => {
              if (event.key === 'Enter' && event.currentTarget.reportValidity()) event.currentTarget.blur()
            }}
          />
        </span>
      </legend>
      <div className="room-swatches">
        {(Object.keys(roomColors) as Swatch[]).map(color => (
          <label className="room-swatch" key={color} title={roomColors[color].label}>
            <input
              className="sr-only" type="radio" name="room-paint" value={color}
              checked={color === value} onChange={() => onChange(color)}
            />
            <span className="sr-only">{roomColors[color].label}</span>
            <span
              className="room-swatch-color" aria-hidden="true"
              style={color === 'original' ? undefined : { background: hex(target, color) }}
            />
          </label>
        ))}
        <label className="room-swatch room-custom" title="Custom color">
          <input
            type="color" aria-label="Custom color" value={current}
            onChange={event => {
              if (isRoomColor(event.target.value)) onChange(event.target.value)
            }}
          />
          <span className="room-swatch-color" data-custom={custom} aria-hidden="true"
            style={custom ? { background: current } : undefined} />
        </label>
      </div>
    </fieldset>
  )
}

function FinishSelect<T extends string>({ label, options, value, onChange }: {
  label: string
  options: Record<T, string>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <label className="room-finish">
      <span>{label}</span>
      <select value={value} onChange={event => onChange(event.target.value as T)}>
        {(Object.keys(options) as T[]).map(option => (
          <option key={option} value={option}>{options[option]}</option>
        ))}
      </select>
    </label>
  )
}

function pick(id: number): Target | undefined {
  if (id === surfaces.wall) return 'wallColor'
  if (id === surfaces.floor || id === surfaces.floorEdge) return 'floorColor'
  if (id === surfaces.roofTrim || id === surfaces.baseboards || id === surfaces.windowFrame || id === surfaces.windowBars) return 'accentColor'
  return pieces.find(piece => pieceIds[piece] === id)
}

function PiecePreview({ appearance, id }: { appearance: RoomAppearance, id: PieceId }) {
  const picture = useRoomPicture(appearance, id)
  return <RoomArtwork picture={picture} />
}

// Queue only the latest tap while the material map is loading. Choosing
// from the list or closing the dialog cancels any outstanding tap.
function useRoomSelection(open: boolean, attempt: number) {
  const [target, setTarget] = useState<Target>('wallColor')
  const [map, setMap] = useState<Uint8ClampedArray | 'failed'>()
  const pending = useRef(-1)

  useEffect(() => {
    if (!open) return
    let current = true
    void loadSelectionMap().then(pixels => {
      if (!current) return
      setMap(pixels)
      const queued = pick(pixels[pending.current])
      if (queued) setTarget(queued)
      pending.current = -1
    }).catch(() => { if (current) setMap('failed') })
    return () => {
      current = false
      pending.current = -1
    }
  }, [open, attempt])

  function select(value: Target | number) {
    pending.current = typeof value === 'number' && !map ? value : -1
    const next = typeof value === 'number' ? map && map !== 'failed' && pick(map[value]) : value
    if (next) setTarget(next)
  }

  return { target, select, map }
}

function Preview({ picture, selection }: { picture: RoomPicture, selection: ReturnType<typeof useRoomSelection> }) {
  const { map, select } = selection
  const [hover, setHover] = useState<Target>()
  const mapFailed = map === 'failed'

  function pixelAt(event: MouseEvent<HTMLDivElement>) {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    const size = roomLayout.pixelSize
    const x = Math.floor((event.clientX - left) * size / width)
    const y = Math.floor((event.clientY - top) * size / height)
    return x >= 0 && y >= 0 && x < size && y < size ? 4 * (y * size + x) + 2 : -1
  }

  return (
    <div
      className="room-settings-preview" data-hover={!!hover} role="group" aria-label="Room preview"
      onPointerMove={event => {
        if (event.pointerType !== 'touch' && map && !mapFailed) setHover(pick(map[pixelAt(event)]))
      }}
      onPointerLeave={() => setHover(undefined)}
      onClick={event => select(pixelAt(event))}
    >
      <RoomArtwork picture={picture} selectionFailed={mapFailed} />
      {hover && !picture.failed && !mapFailed && <span className="room-preview-label">{targets[hover]}</span>}
    </div>
  )
}

type RoomSettingsProps = {
  picture: RoomPicture
  appearance: RoomAppearance
  open: boolean
  onChange: (appearance: RoomAppearance) => void
  onClose: () => void
}

export default function RoomSettings({ picture, appearance, open, onChange, onClose }: RoomSettingsProps) {
  const selection = useRoomSelection(open, picture.attempt)
  const { target, select } = selection
  const [downloadFailed, setDownloadFailed] = useState(false)

  function save(piece?: PieceId) {
    setDownloadFailed(false)
    void downloadRoom(appearance, piece).catch(() => setDownloadFailed(true))
  }

  function update<Field extends keyof RoomAppearance>(field: Field, value: RoomAppearance[Field]) {
    onChange({ ...appearance, [field]: value })
  }

  function changeColor(color: RoomColor) {
    if (!isPiece(target)) {
      update(target, color)
      return
    }
    const colors = { ...appearance.furnitureColors }
    if (color === 'original') delete colors[target]
    else colors[target] = color
    update('furnitureColors', colors)
  }

  return (
    <RoomDialog id="room-settings" className="room-settings" label="Settings" open={open} onClose={onClose}>
      <header className="room-panel-heading">
        <h1>Room settings</h1>
        <button type="button" className="room-close" aria-label="Close settings" onClick={onClose}>×</button>
      </header>
      {open && (
        <div className="room-settings-body">
          <div className="room-settings-scene">
            <Preview picture={picture} selection={selection} />
            <div className="room-time" role="group" aria-label="Time of day">
              {(Object.keys(windowViews) as RoomAppearance['windowView'][]).map(view => (
                <button
                  type="button" key={view} aria-pressed={appearance.windowView === view}
                  onClick={() => update('windowView', view)}
                >
                  <span className={`room-time-${view}`} aria-hidden="true" />
                  {windowViews[view]}
                </button>
              ))}
            </div>
          </div>
          <div className="room-settings-controls">
            <p>Pick a surface or piece in the preview, or choose one below.</p>
            <div className="room-targets">
              {Object.entries(groups).map(([name, group]) => (
                <fieldset key={name}>
                  <legend>{name}</legend>
                  <div>
                    {(Object.keys(group) as Target[]).map(id => (
                      <button type="button" key={id} onClick={() => select(id)} aria-pressed={target === id}>
                        <span style={{ background: hex(id, selectedColor(appearance, id)) }} />
                        {targets[id]}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
            <label className="room-target-select">
              <span className="sr-only">Edit color</span>
              <select value={target} onChange={event => select(event.target.value as Target)}>
                {Object.entries(groups).map(([name, group]) => (
                  <optgroup key={name} label={name}>
                    {Object.entries(group).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="room-paint-editor">
              <ColorSwatches key={target} target={target} value={selectedColor(appearance, target)} onChange={changeColor} />
              {isPiece(target) && (
                <div className="room-piece-export">
                  <PiecePreview key={target} appearance={appearance} id={target} />
                  <button type="button" className="room-retro-button room-download" onClick={() => save(target)}>
                    Save {Object.hasOwn(characterChoices, target) ? 'character' : 'piece'} PNG
                  </button>
                </div>
              )}
              {target === 'wallColor' && <FinishSelect label="Wall finish" options={wallFinishes} value={appearance.wallFinish} onChange={value => update('wallFinish', value)} />}
              {target === 'floorColor' && <FinishSelect label="Floor finish" options={floorFinishes} value={appearance.floorFinish} onChange={value => update('floorFinish', value)} />}
              {target === 'accentColor' && (
                <>
                  <FinishSelect label="Trim finish" options={trimFinishes} value={appearance.trimFinish} onChange={value => update('trimFinish', value)} />
                  <FinishSelect label="Window frame finish" options={trimFinishes} value={appearance.frameFinish} onChange={value => update('frameFinish', value)} />
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <footer className="room-settings-footer">
        <button type="button" className="room-settings-reset" onClick={() => onChange(defaultAppearance)}>Reset appearance</button>
        {downloadFailed && <span role="alert">PNG unavailable. Try again.</span>}
        <button type="button" className="room-retro-button room-download" onClick={() => save()}>Save room PNG</button>
        <button type="button" className="room-retro-button" onClick={onClose}>Done</button>
      </footer>
    </RoomDialog>
  )
}
