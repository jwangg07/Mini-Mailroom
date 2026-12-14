import type { ReactNode } from 'react'
import { MailTool } from '../mail/MailIcon'
import { LetterMark } from '../mail/Postage'

type HeadingProps = {
  title: string
  children?: ReactNode
  back?: () => void
}

export default function MailHeading({ title, children, back }: HeadingProps) {
  return (
    <header className="post-heading">
      {back ? <MailTool icon="back" label="All folders" onClick={back} /> : <LetterMark />}
      <h1 title={title} className={back ? 'folder-title' : ''}>{title}</h1>
      {children}
    </header>
  )
}
