import { useRouteError } from 'react-router'
import { Button } from '../ui/kit'

/** A page that broke or couldn't be fetched, for example right after a new version went live. */
export function Broken() {
  console.error(useRouteError())
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-title">This page didn't load</h1>
      <p className="max-w-sm text-muted">Reload to get the latest version. Anything you've saved is safe.</p>
      <Button type="button" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </main>
  )
}
