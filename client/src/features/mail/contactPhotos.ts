import type { User } from '../auth/types'

type LoadPhotos = (addresses: string[]) => Promise<Record<string, string>>
type Batch = { addresses: string[]; result: ReturnType<LoadPhotos> }

// Scope lookups to the current account. Avatars mounted in the same render
// share a request, including when revisiting a folder or opening a message.
export function photoLookup(user: User | null, load: LoadPhotos) {
  const cache = new Map<string, Promise<string | undefined>>()
  let batch: Batch | undefined

  function newBatch(): Batch {
    const addresses: string[] = []
    const result = Promise.resolve().then(() => {
      if (batch?.addresses === addresses) batch = undefined
      return load(addresses)
    }).catch(() => {
      // Photos are optional. A failed batch can retry on the next visit.
      for (const address of addresses) cache.delete(address)
      return {}
    })
    return { addresses, result }
  }

  return function lookup(address?: string) {
    const key = address?.toLowerCase()
    if (!user || !key || key.length > 254 || !/^[^\s<>,@]+@[^\s<>,@]+$/.test(key)) return
    if (key === user.email.toLowerCase() && user.picture) return Promise.resolve(user.picture)
    if (!user.contactPhotos) return

    const cached = cache.get(key)
    if (cached) return cached
    if (!batch || batch.addresses.length === 20) batch = newBatch()
    batch.addresses.push(key)
    const photo = batch.result.then(results => results[key])
    cache.set(key, photo)
    return photo
  }
}
