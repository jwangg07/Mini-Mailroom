import { useState } from 'react'
import RoomArtwork from './RoomArtwork'
import RoomDialog from './RoomDialog'
import { defaultAppearance, floorFinishes, roomColors, trimFinishes, wallFinishes, windowViews } from './roomAppearance'
import type { RoomAppearance, RoomColor } from './roomAppearance'
import { furnitureChoices } from './roomFurniture'
import type { FurnitureId } from './roomFurniture'
import './roomSettings.css'

function ColorSwatches({
  label, value, onChange,
}: {
  label: string
  value: RoomColor
  onChange: (color: RoomColor) => void
}) {
  return (
    <fieldset className="room-colors">
      <legend>{label} <span>{roomColors[value].label}</span></legend>
      <div className="room-swatches">
        {(Object.keys(roomColors) as RoomColor[]).map((color) => {
          const choice = roomColors[color]
          return (
            <label className="room-swatch" key={color} title={choice.label}>
              <input
                className="sr-only"
                type="radio"
                name={label}
                value={color}
                checked={color === value}
                onChange={() => onChange(color)}
              />
              <span className="sr-only">{choice.label}</span>
              <span
                className="room-swatch-color"
                aria-hidden="true"
                style={choice.rgb ? { background: `rgb(${choice.rgb.join(' ')})` } : undefined}
              />
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function FinishSelect<T extends string>({
  label, options, value, onChange,
}: {
  label: string
  options: Record<T, string>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <label className="room-finish">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {(Object.keys(options) as T[]).map((option) => (
          <option key={option} value={option}>{options[option]}</option>
        ))}
      </select>
    </label>
  )
}

type RoomSettingsProps = {
  appearance: RoomAppearance
  open: boolean
  onChange: (appearance: RoomAppearance) => void
  onClose: () => void
}

export default function RoomSettings({ appearance, open, onChange, onClose }: RoomSettingsProps) {
  const [piece, setPiece] = useState<FurnitureId>('mail-shelf')

  function update<Field extends keyof RoomAppearance>(field: Field, value: RoomAppearance[Field]) {
    onChange({ ...appearance, [field]: value })
  }

  function updateFurnitureColor(color: RoomColor) {
    const colors = { ...appearance.furnitureColors }
    if (color === 'original') delete colors[piece]
    else colors[piece] = color
    update('furnitureColors', colors)
  }

  return (
    <RoomDialog id="room-settings" className="room-settings" label="Settings" open={open} onClose={onClose}>
      <header className="room-panel-heading">
        <h1>Settings</h1>
        <button type="button" className="room-close" aria-label="Close settings" onClick={onClose}>×</button>
      </header>
      {open && (
        <div className="room-settings-body">
          <div className="room-settings-preview" role="img" aria-label="Room preview">
            <RoomArtwork appearance={appearance} />
          </div>
          <div className="room-settings-controls">
            <fieldset className="room-settings-group">
              <legend>Walls</legend>
              <ColorSwatches label="Wall color" value={appearance.wallColor} onChange={(value) => update('wallColor', value)} />
              <FinishSelect label="Wall finish" options={wallFinishes} value={appearance.wallFinish} onChange={(value) => update('wallFinish', value)} />
            </fieldset>
            <fieldset className="room-settings-group">
              <legend>Floor</legend>
              <ColorSwatches label="Floor color" value={appearance.floorColor} onChange={(value) => update('floorColor', value)} />
              <FinishSelect label="Floor finish" options={floorFinishes} value={appearance.floorFinish} onChange={(value) => update('floorFinish', value)} />
            </fieldset>
            <fieldset className="room-settings-group">
              <legend>Furniture</legend>
              <FinishSelect label="Piece" options={furnitureChoices} value={piece} onChange={setPiece} />
              <ColorSwatches label="Furniture color" value={appearance.furnitureColors[piece] ?? 'original'} onChange={updateFurnitureColor} />
            </fieldset>
            <fieldset className="room-settings-group">
              <legend>Trim and window</legend>
              <ColorSwatches label="Accent color" value={appearance.accentColor} onChange={(value) => update('accentColor', value)} />
              <FinishSelect label="Trim finish" options={trimFinishes} value={appearance.trimFinish} onChange={(value) => update('trimFinish', value)} />
              <FinishSelect label="Window frame finish" options={trimFinishes} value={appearance.frameFinish} onChange={(value) => update('frameFinish', value)} />
              <FinishSelect label="Window view" options={windowViews} value={appearance.windowView} onChange={(value) => update('windowView', value)} />
            </fieldset>
          </div>
        </div>
      )}
      <footer className="room-settings-footer">
        <button type="button" className="room-settings-reset" onClick={() => onChange(defaultAppearance)}>Reset appearance</button>
        <button type="button" className="room-retro-button" onClick={onClose}>Done</button>
      </footer>
    </RoomDialog>
  )
}
