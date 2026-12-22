import { useState } from 'react'
import { useSession } from '../auth/sessionContext'
import { Button, Notice } from '../ui/kit'

/** The history couldn't be loaded: why, and a way to try again. `wholePage` when nothing else on the page has a heading. */
export function LoadError({ message, wholePage = false }: { message: string; wholePage?: boolean }) {
  const { loadHistory } = useSession()
  const [busy, setBusy] = useState(false)
  const Heading = wholePage ? 'h1' : 'h2'

  async function retry() {
    setBusy(true)
    await loadHistory(true).catch(() => {}) // the new message arrives through the session
    setBusy(false)
  }

  return (
    <div className="max-w-md space-y-4">
      <Heading className="text-xl">Your check-ins didn't load</Heading>
      <Notice tone="error">{message}</Notice>
      <Button type="button" variant="secondary" onClick={retry} disabled={busy}>
        {busy ? 'Trying again…' : 'Try again'}
      </Button>
    </div>
  )
}
