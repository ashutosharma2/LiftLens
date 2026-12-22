import { Link, useViewTransitionState } from 'react-router'
import type { HistoryItem } from '../api/client'
import { posterInput } from './design'
import { Poster } from './Poster'

/** A poster that opens its check-in. The one that's pressed moves to its place on the report. */
export function PosterLink({ item, number, label, labelled = false }: { item: HistoryItem; number: number; label: string; labelled?: boolean }) {
  const to = `/check-ins/${number}`
  const moving = useViewTransitionState(to)
  return (
    <Link to={to} viewTransition aria-label={label} className="block" style={{ viewTransitionName: moving ? 'poster' : undefined }}>
      <Poster {...posterInput(item, number)} labelled={labelled} />
    </Link>
  )
}
