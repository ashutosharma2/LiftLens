import { PHOTOS_PER_CHECKIN } from '../measure/photoSet'

/** How far the check-in has come: one block per photo. */
export function PhotoCount({ done }: { done: number }) {
  return (
    <div role="img" aria-label={`${done} of ${PHOTOS_PER_CHECKIN} photos done`} className="flex items-center gap-2">
      {Array.from({ length: PHOTOS_PER_CHECKIN }, (_, i) => (
        <span key={i} aria-hidden className={`h-3 flex-1 border-2 border-ink ${i < done ? 'bg-ink' : ''}`} />
      ))}
    </div>
  )
}
