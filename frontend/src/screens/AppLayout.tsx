import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { account } from '../auth/session'
import { SessionProvider } from '../auth/SessionProvider'
import { buttonClass } from '../ui/buttonClass'
import { Wordmark } from '../ui/kit'
import { useFocusOnArrival } from '../ui/useFocusOnArrival'

const PAGES = [
  { to: '/', label: 'Overview' },
  { to: '/progress', label: 'Progress' },
  { to: '/settings', label: 'Settings' },
]

/** Full page shown while the app works out what to show. */
export function Loading() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center">
      <span aria-hidden className="animate-loading">
        <Wordmark />
      </span>
      <span className="sr-only">Loading</span>
    </div>
  )
}

/** Shell for signed-in screens. Sends signed-out visitors to sign in, then back. */
export function AppLayout() {
  const { pathname } = useLocation()
  const [state, setState] = useState<'checking' | 'in' | 'out'>('checking')

  useEffect(() => {
    account.isSignedIn().then((ok) => setState(ok ? 'in' : 'out'))
  }, [])

  if (state === 'checking') return <Loading />
  if (state === 'out') return <Navigate to={`/signin?next=${encodeURIComponent(pathname)}`} replace />

  // A check-in has the screen to itself: the camera needs the room.
  const focused = pathname === '/check-in'
  return (
    <SessionProvider>
      <a href="#main" className="sr-only z-50 bg-ink px-4 py-2 font-semibold text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <Header focused={focused} />
      <Main focused={focused} />
      {!focused && <TabBar />}
      <ScrollRestoration />
    </SessionProvider>
  )
}

function Main({ focused }: { focused: boolean }) {
  const ref = useFocusOnArrival<HTMLElement>()
  return (
    <main
      ref={ref}
      id="main"
      tabIndex={-1}
      className={`mx-auto w-full max-w-6xl px-5 outline-none focus-visible:outline-none sm:px-8 ${focused ? 'pb-8' : 'pb-32 md:pb-24'}`}
    >
      <Outlet />
    </main>
  )
}

function Header({ focused }: { focused: boolean }) {
  return (
    <header className="sticky top-0 z-30 bg-ground">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-5 sm:px-8 md:gap-10">
        <Link to="/" aria-label="LiftLens overview" className="flex min-h-11 items-center">
          <Wordmark />
        </Link>
        {focused ? (
          <Link to="/" className={buttonClass('quiet', 'ml-auto -mr-5 whitespace-nowrap')}>
            Leave check-in
          </Link>
        ) : (
          <>
            <nav aria-label="Main" className="hidden h-full gap-7 md:flex">
              {PAGES.map(({ to, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex items-center border-y-4 border-transparent font-semibold ${isActive ? 'border-b-ink' : 'text-muted hover:text-ink'}`
                  }
                >
                  {label}
                </NavLink>
              ))}
            </nav>
            {/* On phones the bottom bar has it. The wrapper hides it, because the button's own display would win. */}
            <div className="ml-auto hidden md:block">
              <Link to="/check-in" className={buttonClass()}>
                New check-in
              </Link>
            </div>
          </>
        )}
      </div>
    </header>
  )
}

/** Phone navigation, with the check-in in thumb's reach. */
function TabBar() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex h-16 border-t-2 border-ink bg-ground md:hidden">
      {PAGES.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          className={({ isActive }) =>
            `flex flex-1 items-center justify-center border-y-4 border-transparent text-sm font-semibold ${isActive ? 'border-t-ink' : 'text-muted'}`
          }
        >
          {label}
        </NavLink>
      ))}
      <Link to="/check-in" className="flex flex-[1.35] items-center justify-center bg-ink text-sm font-semibold whitespace-nowrap text-paper -outline-offset-6 focus-visible:outline-paper">
        New check-in
      </Link>
    </nav>
  )
}
