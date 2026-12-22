import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { getHistory, SignedOutError, type History } from '../api/client'
import { SessionContext, type SessionData } from './sessionContext'
import { account, apiDeps, type Profile } from './session'

/**
 * Loads the signed-in user's history and profile once and shares them with
 * every screen. History is the app's only API read, and it reads the whole
 * history each time, so screens use this copy instead of asking again.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const pathRef = useRef(location.pathname)
  const loadingRef = useRef<Promise<History> | null>(null)
  const [history, setHistory] = useState<History | null>(null)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<Profile>({ email: '', name: '' })

  useEffect(() => {
    pathRef.current = location.pathname
  }, [location.pathname])

  const loadHistory = useCallback(
    (fresh = false) => {
      if (loadingRef.current && !fresh) return loadingRef.current
      setError('')
      const loading = getHistory(apiDeps).then(
        (loaded) => {
          setHistory(loaded)
          return loaded
        },
        async (err) => {
          loadingRef.current = null // so the next call tries again
          if (err instanceof SignedOutError) {
            await account.signOut().catch(() => {})
            navigate(`/signin?expired=1&next=${encodeURIComponent(pathRef.current)}`, { replace: true })
          } else {
            setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
          }
          throw err
        },
      )
      loadingRef.current = loading
      return loading
    },
    [navigate],
  )

  useEffect(() => {
    loadHistory().catch(() => {}) // shown through `error`
    // Without a profile the heading over the check-ins just has no name.
    account.profile().then(setProfile, () => {})
  }, [loadHistory])

  const value = useMemo<SessionData>(
    () => ({ history, error, loadHistory, profile, setProfile }),
    [history, error, loadHistory, profile],
  )
  return <SessionContext value={value}>{children}</SessionContext>
}
