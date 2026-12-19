import type { ComponentProps } from 'react'

const icons = {
  back: 'M20 12H4m7-7-7 7 7 7',
  previous: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink: 'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
  refresh: 'M20 5v5h-5M4 19v-5h5M5 9a8 8 0 0 1 14-2l1 3M4 14l1 3a8 8 0 0 0 14-2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  archive: 'M3 4h18v4H3zM5 8v12h14V8m-9 4h4',
  trash: 'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  compose: 'M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 5l3 3M9 12l9-9a2.12 2.12 0 0 1 3 3l-9 9-4 1z',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  collapseRows: 'M3 9h18M3 15h18M9 3l3 3 3-3M9 21l3-3 3 3',
  expandRows: 'M3 10h18M3 14h18M9 6l3-3 3 3M9 18l3 3 3-3',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4.5 20a7.5 5 0 0 1 15 0',
  restore: 'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 8v5l3 2',
  label: 'M4 4h8l9 9-8 8-9-9ZM9.5 8.5a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  star: 'm12 2.5 3 6.2 6.8 1-4.9 4.8 1.1 6.7-6-3.2-6 3.2 1.1-6.7-4.9-4.8 6.8-1Z',
  unread: 'M3 5h18v14H3zM3 6l9 7 9-7',
  read: 'M3 9l9-6 9 6v11H3zM3 9l9 6 9-6M3 20l6.5-6.5M21 20l-6.5-6.5',
  inbox: 'M3 13l3-9h12l3 9v7H3zM3 13h5l1.5 3h5l1.5-3h5',
  sent: 'M3 10 21 3l-7 18-3-8Z M11 13 21 3',
  reply: 'M10 5 3 11l7 6v-4c5 0 9 1 11 6 0-8-4-11-11-11z',
  text: 'M4 8V5h16v3M12 5v14m-4 0h8',
  external: 'M14 4h6v6m0-6L10 14m0-9H4v15h15v-6',
  check: 'm4 12 5 5L20 6',
  clip: 'm20 11-8 8a6 6 0 0 1-8.5-8.5l8-8A4 4 0 0 1 17 8l-8 8a2 2 0 0 1-3-3l7.5-7.5',
} as const

export type IconName = keyof typeof icons

export function MailIcon({ name }: { name: IconName }) {
  return (
    <svg className="mail-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  )
}

export function DensityTool({ collapsed, toggleDensity }: { collapsed: boolean; toggleDensity: () => void }) {
  return <MailTool icon={collapsed ? 'expandRows' : 'collapseRows'}
    label={collapsed ? 'Expand messages' : 'Collapse messages'} onClick={toggleDensity} />
}

type ToolProps = ComponentProps<'button'> & { icon: IconName, label: string, busy?: boolean }

// Keep keyboard focus on the same tool while a mailbox update is pending.
export function MailTool({ icon, label, busy, onClick, className = '', ...props }: ToolProps) {
  return (
    <button type="button" className={`mail-tool ${className}`} aria-label={label} title={label}
      aria-disabled={busy || undefined} onClick={busy ? undefined : onClick} {...props}>
      <MailIcon name={icon} />
    </button>
  )
}
