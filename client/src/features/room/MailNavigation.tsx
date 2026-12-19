import type { ReactNode } from 'react'
import { MailIcon } from '../mail/MailIcon'
import type { Station } from './roomLayout'

const sections = [
  { station: 'inbox', icon: 'inbox', label: 'Inbox' },
  { station: 'sent', icon: 'sent', label: 'Sent' },
  { station: 'trash', icon: 'trash', label: 'Trash' },
  { station: 'organizer', icon: 'folder', label: 'Folders' },
  { station: 'compose', icon: 'compose', label: 'Compose' },
] as const

export type MailNavigationProps = {
  active: Exclude<Station, 'assistant'>
  onNavigate: (station: Station) => void
  panelActions: ReactNode
  onCurrent?: () => void
}

export default function MailNavigation({ active, onNavigate, panelActions, onCurrent }: MailNavigationProps) {
  return (
    <header className="mail-heading">
      <nav className="mail-sections" aria-label="Mailbox">
        {sections.map(({ station, icon, label }) => (
          <button key={station} type="button"
            className={station === 'compose' ? 'mail-write' : 'mail-section'}
            aria-current={station === active ? 'page' : undefined}
            aria-label={label}
            title={station === 'organizer' ? 'Folders and Gmail labels' : label}
            onClick={() => station === active ? onCurrent?.() : onNavigate(station)}>
            <MailIcon name={icon} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {panelActions}
    </header>
  )
}
