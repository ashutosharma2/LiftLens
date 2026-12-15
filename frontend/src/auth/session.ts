import {
  deleteUserAttributes,
  fetchAuthSession,
  getCurrentUser,
  signOut,
  updatePassword,
  updateUserAttributes,
} from 'aws-amplify/auth'
import type { ApiDeps } from '../api/client'

export interface Profile {
  email: string
  /** Display name the user chose in Settings, or an empty string. */
  name: string
}

/** The current ID token, refreshed by Amplify when it's near expiry. */
async function getIdToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession()
    return session.tokens?.idToken?.toString() ?? null
  } catch {
    return null
  }
}

export const apiDeps: ApiDeps = { getIdToken, fetch: (...args) => fetch(...args) }

/** Everything the app does with the signed-in account. All of it goes to Cognito. */
export const account = {
  async isSignedIn(): Promise<boolean> {
    try {
      await getCurrentUser()
      return true
    } catch {
      return false
    }
  },

  /** Read from the ID token, so it costs no request. */
  async profile(): Promise<Profile> {
    const session = await fetchAuthSession()
    const claims = session.tokens?.idToken?.payload ?? {}
    return { email: String(claims.email ?? ''), name: String(claims.name ?? '') }
  },

  /** Saves the display name in Cognito, next to the email. Empty removes it. */
  async saveName(name: string): Promise<void> {
    if (name) await updateUserAttributes({ userAttributes: { name } })
    else await deleteUserAttributes({ userAttributeKeys: ['name'] })
    // The old token still carries the old name; fetch one with the new name.
    await fetchAuthSession({ forceRefresh: true })
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await updatePassword({ oldPassword, newPassword })
  },

  /** `everywhere` also ends this account's sessions on other devices. */
  async signOut(everywhere = false): Promise<void> {
    await signOut({ global: everywhere })
  },
}
