import { PHOTOS_PER_CHECKIN } from '../measure/photoSet'

/** How far the check-in has come: one line per photo. */
export function PhotoCount({ done }: { done: number }) {
  return (
    <div role="img" aria-label={`${done} of ${PHOTOS_PER_CHECKIN} photos done`} className="flex items-center gap-2">
      {Array.from({ length: PHOTOS_PER_CHECKIN }, (_, i) => (
        <span key={i} aria-hidden className="relative h-1 flex-1 overflow-hidden rounded-full bg-line">
          <span
            className={`absolute inset-0 origin-left rounded-full bg-accent transition-transform duration-700 ease-measure ${i < done ? '' : 'scale-x-0'}`}
          />
        </span>
      ))}
    </div>
  )
}
