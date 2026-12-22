import { useState } from 'react'
import { useNavigate } from 'react-router'
import { saveMeasurement, SignedOutError } from '../api/client'
import { account, apiDeps } from '../auth/session'
import { useSession } from '../auth/sessionContext'
import { STEP_FOCUS } from '../capture/stepFocus'
import { checkInBody, meanRatio, savesFlagged, type AcceptedPhoto } from '../measure/photoSet'
import { Button, Notice } from '../ui/kit'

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
    navigate(path, { replace: true, state: { saved: true } })
  }

  return (
    <div {...STEP_FOCUS} className="mx-auto max-w-xl py-8 outline-none focus-visible:outline-none lg:py-14">
      <title>Save your check-in | LiftLens</title>
      <h1 className="heading">Save this check-in?</h1>
      <p className="mt-3 leading-relaxed">All three photos are measured. The average evens out how you stood each time.</p>

      <dl className="mt-7 divide-y divide-line border-y-2 border-ink">
        {photos.map((photo, i) => (
          <div key={i} className="flex items-baseline justify-between gap-6 py-2.5">
            <dt>
              Photo {i + 1}
              {(photo.flagged || photo.offPose) && <span className="ml-3 bg-yellow px-1.5 py-0.5 text-sm">{photo.flagged ? 'outline looks off' : 'arms off'}</span>}
            </dt>
            <dd className="numeral text-lg font-semibold">{photo.ratio.toFixed(2)}</dd>
          </div>
        ))}
        <div className="flex items-end justify-between gap-6 pt-5 pb-5">
          <dt className="font-bold">Average, shoulder to waist</dt>
          <dd className="reading text-7xl sm:text-8xl">{mean.toFixed(2)}</dd>
        </div>
      </dl>

      <div className="mt-7 space-y-4">
        {flagged && (
          <Notice tone="flag">
            {shoulderFlagged
              ? "One photo's shoulder outline looked off, so this check-in will be saved flagged: it stays in your history but won't count towards progress. Start over to retake it."
              : "In at least one photo your arms were held differently from your baseline, so this check-in will be saved flagged: it stays in your history with its arm angles but won't count towards progress. Start over to retake it."}
          </Notice>
        )}
        {saveError && <Notice tone="error">{saveError}</Notice>}
        <div className="grid grid-cols-2 gap-3">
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
