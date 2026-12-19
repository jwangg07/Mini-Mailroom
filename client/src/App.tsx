import { lazy, Suspense } from 'react'
import AccountPanel from './features/auth/AccountPanel'
import { useSession } from './features/auth/useSession'
import { PhotoProvider } from './features/mail/MailAvatar'
import IsometricMailroom from './features/room/IsometricMailroom'

const Mailbox = lazy(() => import('./features/mail/Mailbox'))

export default function App() {
  const session = useSession()
  const dev = /^\/dev\/?$/.test(window.location.pathname)

  return (
    <PhotoProvider user={session.user}>
      {dev ? (
        <main className={session.user ? 'mailroom mailroom-signed-in' : 'mailroom'}>
          <AccountPanel {...session} loginHref="/auth/google/login?return_to_dev=true" />
          {session.user && (
            <Suspense fallback={<p role="status">Loading your mailbox…</p>}>
              <Mailbox key={session.user.id} />
            </Suspense>
          )}
        </main>
      ) : <IsometricMailroom session={session} />}
    </PhotoProvider>
  )
}
