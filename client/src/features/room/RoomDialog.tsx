import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type RoomDialogProps = {
  id: string
  label: string
  className: string
  open: boolean
  onClose: () => void
  children: ReactNode
}

export default function RoomDialog({ id, label, className, open, onClose, children }: RoomDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element || element.open === open) return
    if (open) element.showModal()
    else element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      id={id}
      className={`room-dialog ${className}`}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        const { clientX, clientY } = event
        if (clientX < left || clientX > right || clientY < top || clientY > bottom) onClose()
      }}
    >
      {children}
    </dialog>
  )
}
