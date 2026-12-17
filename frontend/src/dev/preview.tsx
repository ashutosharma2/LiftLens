// The dev-only preview page (preview.html): the app's real screens with made-up
// check-ins, for designing and demonstrating without an account or the API.
// Nothing here is part of the production build, and nothing is saved.
//   preview.html?data=full#/progress   (data: full, first, steady, flagged, offpose, empty, loading, error)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import type { CheckInBody, History } from '../api/client'
import { account, apiDeps } from '../auth/session'
import '../index.css'
import { routes } from '../routes'
import { applyMotionSetting } from '../ui/motion'
import { SAMPLES, sampleHistory } from './sampleHistory'

applyMotionSetting()

const params = new URLSearchParams(location.search)
const scenario = params.get('data') ?? 'full'
const rows = [...(SAMPLES[scenario] ?? SAMPLES.full)]
let profile = { email: 'sample@liftlens.test', name: 'Sam' }

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

apiDeps.getIdToken = async () => 'sample-token'
apiDeps.fetch = async (_path, init) => {
  if (scenario === 'loading') return new Promise<Response>(() => {})
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (scenario === 'error') return json(503, {})
  if (init?.method === 'POST') {
    const { photos } = JSON.parse(String(init.body)) as CheckInBody
    const mean = photos.reduce((sum, p) => sum + p.shoulderEdgePx / p.waistEdgePx, 0) / photos.length
    rows.push([0, +mean.toFixed(4)])
    const history: History = sampleHistory(rows)
    const saved = history.measurements.at(-1)!
    return json(201, { measurement: saved, score: saved.score, sinceLast: saved.sinceLast })
  }
  return json(200, sampleHistory(rows))
}

Object.assign(account, {
  isSignedIn: async () => true,
  profile: async () => profile,
  saveName: async (name: string) => void (profile = { ...profile, name }),
  changePassword: async () => {},
  signOut: async () => {},
} satisfies Partial<typeof account>)

const router = createMemoryRouter(routes, { initialEntries: [location.hash.slice(1) || '/'] })
// Keeps the address in step, so a reload stays on the same screen.
router.subscribe(({ location: at }) => history.replaceState(null, '', `#${at.pathname}${at.search}`))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
    <p className="pointer-events-none fixed bottom-20 left-3 z-50 rounded-md bg-flag px-2 py-1 text-xs font-semibold text-ground md:bottom-3">
      Sample data
    </p>
  </StrictMode>,
)
