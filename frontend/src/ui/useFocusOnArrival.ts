import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * Keeps a keyboard or screen-reader user's place between pages. When the link
 * they followed is gone from the new page, focus would fall back to the top of
 * the document; this moves it to the new page's content instead.
 */
export function useFocusOnArrival<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const { key } = useLocation()
  useEffect(() => {
    // 'default' is the first page of the visit: nothing was followed to get there.
    if (key !== 'default' && document.activeElement === document.body) ref.current?.focus({ preventScroll: true })
  }, [key])
  return ref
}
