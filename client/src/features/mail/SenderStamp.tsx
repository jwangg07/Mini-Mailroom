import { correspondent } from './mailPresentation'

export default function SenderStamp({ header }: { header: string }) {
  const { initial, tone } = correspondent(header)
  return <span className="sender-stamp" data-tone={tone} aria-hidden="true">{initial}</span>
}
