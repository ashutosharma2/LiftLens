import { createContext, use } from 'react'
import type { History } from '../api/client'
import type { Profile } from './session'

export interface SessionData {
  /** Null until the first load finishes. */
  history: History | null
  /** Why the last load failed, in words for the user, or an empty string. */
  error: string
  /** The shared copy, or a new request when `fresh` or when the last one failed. */
  loadHistory: (fresh?: boolean) => Promise<History>
  profile: Profile
  setProfile: (profile: Profile) => void
}

export const SessionContext = createContext<SessionData | null>(null)

export function useSession(): SessionData {
  const session = use(SessionContext)
  if (!session) throw new Error('useSession needs a SessionProvider above it')
  return session
}
