// The figure's pictures: five files for each of 48 angles, fetched when they're
// needed and kept for the visit. They are always real files, never inlined, so
// they load under the app's Content Security Policy.
import { FRAMES } from './bodyModel'

const FILES = import.meta.glob<string>('./frames/*', { eager: true, import: 'default', query: '?url&no-inline' })

const PARTS = [
  'body.webp', // the figure as sculpted
  'muscles.jpg', // which muscle group each pixel belongs to
  'sizes.webp', // the shoulders with the largest and the smallest side delts
  'moves.webp', // where each pixel goes on the way to those sizes
  'sizemuscles.jpg', // the muscle groups at those sizes
]

/** The five pictures of one angle, in the order the renderer reads them. */
export type Frame = HTMLImageElement[]

export function frameUrls(index: number): string[] {
  return PARTS.map((part) => FILES[`./frames/${String(index).padStart(2, '0')}-${part}`])
}

const ready = new Map<number, Frame>()
const pending = new Map<number, Promise<Frame>>()

const RETRY_MS = 500

async function fetchImage(url: string): Promise<HTMLImageElement> {
  const picture = new Image()
  picture.src = url
  await picture.decode()
  return picture
}

/** One picture, with a second try: a phone's connection drops one now and then. */
async function image(url: string): Promise<HTMLImageElement> {
  try {
    return await fetchImage(url)
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    return fetchImage(url)
  }
}

export function loadFrame(index: number): Promise<Frame> {
  const started = pending.get(index)
  if (started) return started
  const loading = Promise.all(frameUrls(index).map(image)).then((frame) => {
    ready.set(index, frame)
    return frame
  })
  pending.set(index, loading)
  // A failed angle can be asked for again later.
  loading.catch(() => pending.delete(index))
  return loading
}

/** The loaded picture closest to an angle's own, so turning never waits. */
export function nearestFrame(index: number): Frame | null {
  for (let away = 0; away <= FRAMES / 2; away++) {
    const frame = ready.get((index + away) % FRAMES) ?? ready.get((index - away + FRAMES) % FRAMES)
    if (frame) return frame
  }
  return null
}

/** Fetches the rest of the turn, outwards from `from`, two angles at a time. */
export async function loadAll(from: number): Promise<void> {
  for (let away = 1; away <= FRAMES / 2; away++) {
    await Promise.allSettled([loadFrame((from + away) % FRAMES), loadFrame((from - away + FRAMES) % FRAMES)])
  }
}
