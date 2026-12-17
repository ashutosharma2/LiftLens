import { useState } from 'react'
import { useNavigate } from 'react-router'
import { saveMeasurement, SignedOutError } from '../api/client'
import { account, apiDeps } from '../auth/session'
import { useSession } from '../auth/sessionContext'
import { PhotoCount } from '../capture/PhotoCount'
import { STEP_FOCUS } from '../capture/stepFocus'
import { checkInBody, meanRatio, savesFlagged, type AcceptedPhoto } from '../measure/photoSet'
import { Button, Notice } from '../ui/kit'
import { RollingNumber } from '../ui/RollingNumber'

/**
 * The check-in's photos and their average, saved only when the person chooses
 * to. The server recomputes every ratio and the average from the photos'
 * ingredients (ADR-009); the numbers here are a preview.
 */
export function SaveStep({ photos, onStartOver }: { photos: AcceptedPhoto[]; onStartOver: () => void }) {
  const navigate = useNavigate()
  const { loadHistory } = useSession()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const flagged = savesFlagged(photos)
  const shoulderFlagged = photos.some((photo) => photo.flagged)
  const mean = meanRatio(photos)

  async function onSave() {
    setSaving(true)
    setSaveError('')
    try {
      await saveMeasurement(apiDeps, checkInBody(photos))
    } catch (err) {
      if (err instanceof SignedOutError) {
        await account.signOut().catch(() => {})
        navigate('/signin?expired=1&next=/check-in', { replace: true })
        return
      }
      setSaveError(err instanceof Error ? err.message : 'Saving failed. Try again.')
      setSaving(false)
      return
    }
    // Saved. The new check-in is the last one; if the list can't be read right now, the overview says so.
    const path = await loadHistory(true).then(
      (history) => `/check-ins/${history.measurements.length}`,
      () => '/',
    )
    navigate(path, { replace: true, state: { saved: true }, viewTransition: true })
  }

  return (
    <div {...STEP_FOCUS} className="mx-auto max-w-2xl py-10 outline-none focus-visible:outline-none lg:py-16">
      <title>Save your check-in | LiftLens</title>
      <PhotoCount done={photos.length} />
      <h1 className="mt-8 text-title leading-tight">Three photos, one number</h1>
      <p className="mt-2 max-w-lg leading-relaxed text-muted">Averaging them evens out how you stood each time.</p>

      <Spread photos={photos} mean={mean} />

      <div className="text-center">
        <RollingNumber value={mean.toFixed(2)} className={`text-score font-semibold ${flagged ? 'text-flag' : 'text-ink'}`} />
        <p className="mt-2 text-muted">Average shoulder to waist</p>
      </div>

      <div className="mt-8 space-y-4">
        {flagged && (
          <Notice tone="flag">
            {shoulderFlagged
              ? "One photo's shoulder outline looked off, so this check-in will be saved flagged: it stays in your history but won't count towards progress. Start over to retake it."
              : "In at least one photo your arms were held differently from your baseline, so this check-in will be saved flagged: it stays in your history with its arm angles but won't count towards progress. Start over to retake it."}
          </Notice>
        )}
        {saveError && <Notice tone="error">{saveError}</Notice>}
        <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
          <Button type="button" variant="secondary" onClick={onStartOver} disabled={saving}>
            Start over
          </Button>
          <Button type="button" onClick={onSave} disabled={saving}>
            {saving ? 'Saving…' : flagged ? 'Save flagged' : 'Save check-in'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** The photos' ratios on one scale, with lines running down to their average. */
function Spread({ photos, mean }: { photos: AcceptedPhoto[]; mean: number }) {
  // At least 0.1 either side, so three close readings look close.
  const reach = Math.max(0.1, ...photos.map((photo) => Math.abs(photo.ratio - mean))) * 1.25
  const at = (ratio: number) => 50 + ((ratio - mean) / reach) * 46
  return (
    <div className="relative mt-12 h-40">
      {/* Revealed from the top rather than drawn: dashes don't follow a stretched drawing. */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-10 h-28 w-full"
        style={{ animation: 'wipe-in 1.1s var(--ease-measure) 0.35s both' }}
      >
        {photos.map((photo, i) => (
          <path
            key={i}
            d={`M${at(photo.ratio)} 0 C${at(photo.ratio)} 60 50 45 50 100`}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2"
            className={photo.flagged || photo.offPose ? 'stroke-flag' : 'stroke-accent'}
          />
        ))}
      </svg>
      {photos.map((photo, i) => (
        <div key={i} className="absolute top-10" style={{ left: `${at(photo.ratio)}%` }}>
          <span
            className={`absolute size-3 -translate-x-1/2 -translate-y-1/2 animate-appear rounded-full ${photo.flagged || photo.offPose ? 'bg-flag' : 'bg-accent'}`}
            style={{ animationDelay: `${i * 160}ms` }}
          />
          {/* Alternating heights keep close readings from covering each other. */}
          <span
            className={`numeral absolute animate-appear text-sm font-semibold tracking-normal whitespace-nowrap ${photo.flagged || photo.offPose ? 'text-flag' : 'text-ink'}`}
            style={{ animationDelay: `${i * 160}ms`, bottom: `${0.75 + i * 1.15}rem`, transform: 'translateX(-50%)' }}
          >
            <span className="sr-only">Photo {i + 1}: </span>
            {photo.ratio.toFixed(2)}
          </span>
        </div>
      ))}
    </div>
  )
}
