import { signOut } from 'aws-amplify/auth'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { saveMeasurement, SignedOutError } from '../api/client'
import { apiDeps } from '../auth/session'
import { checkInBody, meanRatio, type AcceptedPhoto } from '../measure/photoSet'
import { Button, Notice, Viewfinder } from '../ui/kit'

/**
 * The check-in's photos and their average, saved only when the person chooses
 * to. The server recomputes every ratio and the average from the photos'
 * ingredients (ADR-009); the numbers here are a preview.
 */
export function SaveStep({ photos, onStartOver }: { photos: AcceptedPhoto[]; onStartOver: () => void }) {
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const flagged = photos.some((photo) => photo.flagged)

  async function onSave() {
    setSaving(true)
    setSaveError('')
    try {
      await saveMeasurement(apiDeps, checkInBody(photos))
      navigate('/history', { replace: true })
    } catch (err) {
      if (err instanceof SignedOutError) {
        await signOut()
        navigate('/signin?expired=1&next=/check-in', { replace: true })
        return
      }
      setSaveError(err instanceof Error ? err.message : 'Saving failed. Try again.')
      setSaving(false)
    }
  }

  return (
    <main>
      <Viewfinder className="space-y-6 bg-graphite-900">
        <h1 className="text-2xl font-semibold">Check-in ready</h1>
        <ol className="grid grid-cols-3 gap-3">
          {photos.map((photo, i) => (
            <li key={i} className="rounded-md border border-graphite-800 bg-graphite-950 p-3 text-center">
              <p className="font-mono text-xs uppercase tracking-wider text-graphite-500">Photo {i + 1}</p>
              <p className={`mt-1 font-mono text-xl ${photo.flagged ? 'text-warn' : 'text-graphite-100'}`}>
                {photo.ratio.toFixed(2)}
              </p>
              {photo.flagged && <p className="mt-0.5 text-xs text-warn">flagged</p>}
            </li>
          ))}
        </ol>
        <div className="text-center">
          <p className="font-mono text-xs uppercase tracking-wider text-graphite-300">Average shoulder-to-waist</p>
          <p className={`mt-1 font-mono text-5xl font-medium ${flagged ? 'text-warn' : 'text-signal'}`}>
            {meanRatio(photos).toFixed(2)}
          </p>
          <p className="mt-2 text-sm text-graphite-300">
            Averaging three photos evens out how you stood each time. Save to add it to your history.
          </p>
        </div>
        {flagged && (
          <Notice tone="info">
            One photo's shoulder outline looked off, so this check-in will be saved flagged: it shows in your history
            but won't count towards progress. Start over to retake it.
          </Notice>
        )}
        {saveError && <Notice tone="error">{saveError}</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="ghost" onClick={onStartOver} disabled={saving}>
            Start over
          </Button>
          <Button type="button" onClick={onSave} disabled={saving}>
            {saving ? 'Saving…' : flagged ? 'Save flagged' : 'Save'}
          </Button>
        </div>
      </Viewfinder>
    </main>
  )
}
