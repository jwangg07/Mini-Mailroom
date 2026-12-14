import { useEffect, useRef, useState } from 'react'
import { MailTool } from './MailIcon'
import type { MailLabel } from './types'

type LabelPickerProps = {
  labels: MailLabel[] | null
  applied: string[]
  error: string
  updating: boolean
  onRetry: () => void
  onChange: (id: string, applied: boolean) => void
}

export default function LabelPicker({ labels, applied, error, updating, onRetry, onChange }: LabelPickerProps) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target) &&
        !button.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  const results = labels?.filter(label => label.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase()))
  return (
    <div className="label-picker" onKeyDown={event => {
      if (open && event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault()
        setOpen(false)
        button.current?.focus()
      }
    }}>
      <MailTool ref={button} label="Labels" icon="label" aria-expanded={open}
        onClick={() => { setOpen(!open); setFilter('') }} />
      {open && (
        <div className="label-menu" tabIndex={-1} ref={panel}>
          <strong>Gmail labels</strong>
          {error && (
            <>
              <p role="alert">{error}</p>
              <button type="button" className="label-retry" onClick={() => {
                button.current?.focus()
                onRetry()
              }}>Retry labels</button>
            </>
          )}
          {!labels && !error && <p role="status">Loading labels…</p>}
          {labels && labels.length > 6 && (
            <input type="search" className="label-filter" aria-label="Find label" placeholder="Find a label…"
              value={filter} onChange={e => setFilter(e.target.value)} />
          )}
          {results?.length === 0 && <p>{filter ? 'No matching labels.' : 'No Gmail labels yet.'}</p>}
          <div className="label-options" role="group" aria-label="Gmail labels">
            {results?.map(label => (
              <label key={label.id}>
                <input type="checkbox" aria-disabled={updating} checked={applied.includes(label.id)}
                  onChange={event => { if (!updating) onChange(label.id, event.target.checked) }} />
                {label.name}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
