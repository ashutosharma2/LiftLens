// Whether the app should move. CSS reads data-motion and the system setting
// itself (index.css); canvas drawings ask here.

const KEY = 'liftlens-motion'
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)')

function stored(): 'off' | null {
  try {
    return localStorage.getItem(KEY) === 'off' ? 'off' : null
  } catch {
    return null // storage can be blocked; the system setting still applies
  }
}

/** Applies the saved choice before the first paint. */
export function applyMotionSetting(): void {
  if (stored() === 'off') document.documentElement.dataset.motion = 'off'
}

export function motionEnabled(): boolean {
  return document.documentElement.dataset.motion !== 'off' && !reduced().matches
}

/** The choice made in Settings, whatever the system asks for. */
export function motionSettingOn(): boolean {
  return document.documentElement.dataset.motion !== 'off'
}

export function systemReducesMotion(): boolean {
  return reduced().matches
}

export function setMotionSetting(on: boolean): void {
  if (on) delete document.documentElement.dataset.motion
  else document.documentElement.dataset.motion = 'off'
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, 'off')
  } catch {
    // Not saved, but it still applies until the page is closed.
  }
}
