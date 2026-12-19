import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '../auth/types'
import { getContactPhotos } from './api'
import { photoLookup } from './contactPhotos'
import { MailIcon } from './MailIcon'
import { correspondent } from './mailPresentation'

const Photos = createContext<ReturnType<typeof photoLookup>>(() => undefined)

export function PhotoProvider({ user, children }: { user: User | null; children: ReactNode }) {
  const lookup = useMemo(() => photoLookup(user, getContactPhotos), [user])
  return <Photos.Provider value={lookup}>{children}</Photos.Provider>
}

export function MailAvatar({ header }: { header: string }) {
  const { address, tone } = correspondent(header)
  const lookup = useContext(Photos)
  const [photo, setPhoto] = useState<{ lookup: typeof lookup; address: string; url: string }>()
  const src = photo?.lookup === lookup && photo.address === address ? photo.url : undefined

  useEffect(() => {
    if (!address) return
    let current = true
    void lookup(address)?.then(url => {
      if (current && url) setPhoto({ lookup, address, url })
    })
    return () => { current = false }
  }, [lookup, address])

  return (
    <span className="mail-avatar" data-tone={tone} aria-hidden="true">
      {src
        ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setPhoto(undefined)} />
        : <MailIcon name="person" />}
    </span>
  )
}
