export type User = {
  id: string
  name: string
  email: string
  picture?: string
  contactPhotos?: boolean
}

export type Session = { user: User | null }
