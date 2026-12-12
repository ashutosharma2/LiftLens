import { useState } from 'react'
import { useSession } from '../auth/sessionContext'
import { Button, Notice } from '../ui/kit'

/** The history couldn't be loaded: why, and a way to try again. */
export function LoadError({ message }: { message: string }) {
  const { loadHistory } = useSession()
  const [busy, setBusy] = useState(false)

  async function retry() {
    setBusy(true)
    await loadHistory(true).catch(() => {}) // the new message arrives through the session
    setBusy(false)
  }

  return (
    <div className="max-w-md space-y-4">
      <h2 className="text-xl">Your check-ins didn't load</h2>
      <Notice tone="error">{message}</Notice>
      <Button type="button" variant="secondary" onClick={retry} disabled={busy}>
        {busy ? 'Trying again…' : 'Try again'}
      </Button>
    </div>
  )
}
