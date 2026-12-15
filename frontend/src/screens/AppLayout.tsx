import { ChartSpline, Plus, Settings2, SquareUser, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { account } from '../auth/session'
import { SessionProvider } from '../auth/SessionProvider'
import { buttonClass } from '../ui/buttonClass'
import { Mark, Wordmark } from '../ui/kit'
import { useFocusOnArrival } from '../ui/useFocusOnArrival'

const PAGES: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Overview', icon: SquareUser },
  { to: '/progress', label: 'Progress', icon: ChartSpline },
  { to: '/settings', label: 'Settings', icon: Settings2 },
]

/** Full page shown while the app works out what to show. */
export function Loading() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center">
      <Mark className="size-10 animate-loading" />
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
      <a href="#main" className="sr-only z-50 rounded-md bg-accent px-4 py-2 font-semibold text-ground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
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
    <header className="sticky top-0 z-30 border-b border-line/60 bg-ground" style={{ viewTransitionName: 'topbar' }}>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-5 sm:px-8 md:gap-10">
        <Link to="/" viewTransition aria-label="LiftLens overview" className="flex min-h-11 items-center">
          <Wordmark />
        </Link>
        {focused ? (
          <Link to="/" viewTransition className={buttonClass('quiet', 'ml-auto -mr-3 px-3 whitespace-nowrap')}>
            <X aria-hidden className="size-5" strokeWidth={1.75} />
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
                  viewTransition
                  className={({ isActive }) =>
                    `relative flex items-center text-[0.9375rem] font-medium transition-colors ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {label}
                      {isActive && (
                        <span
                          aria-hidden
                          className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-accent"
                          style={{ viewTransitionName: 'nav-marker' }}
                        />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
            {/* On phones the tab bar has it. The wrapper hides it, because the button's own display would win. */}
            <div className="ml-auto hidden md:block">
              <Link to="/check-in" viewTransition className={buttonClass()}>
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
  const [overview, progress, settings] = PAGES
  const tab = ({ to, label, icon: Icon }: (typeof PAGES)[number]) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/'}
      viewTransition
      className={({ isActive }) =>
        `relative flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium ${isActive ? 'text-ink' : 'text-faint'}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span aria-hidden className="absolute top-0 h-0.5 w-10 rounded-full bg-accent" style={{ viewTransitionName: 'nav-marker' }} />
          )}
          <Icon aria-hidden className="size-5" strokeWidth={1.75} />
          {label}
        </>
      )}
    </NavLink>
  )
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex h-18 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] md:hidden"
      style={{ viewTransitionName: 'tabbar' }}
    >
      {tab(overview)}
      {tab(progress)}
      {tab(settings)}
      <Link to="/check-in" viewTransition className="flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-ink">
        <span className="flex size-7 items-center justify-center rounded-[9px] bg-accent text-ground transition-transform active:scale-90">
          <Plus aria-hidden className="size-5" strokeWidth={2.25} />
        </span>
        Check in
      </Link>
    </nav>
  )
}
