import { useEffect, useState } from 'react'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

/**
 * A number whose digits roll to their value, like a counter. Screen readers get
 * the plain number. `value` is already formatted: rounding is the caller's job.
 */
export function RollingNumber({ value, className = '' }: { value: string; className?: string }) {
  // Starts at zero, then rolls to the value after the first paint.
  const [rolled, setRolled] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setRolled(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <span className={`numeral inline-flex leading-none ${className}`}>
      <span className="sr-only">{value}</span>
      {[...value].map((char, i) => {
        const digit = DIGITS.indexOf(char)
        // Keyed from the right, so digits keep their place when the number grows.
        const key = value.length - i
        if (digit < 0) {
          return (
            <span key={`s${key}`} aria-hidden>
              {char}
            </span>
          )
        }
        return (
          <span key={key} aria-hidden className="inline-block h-[1em] overflow-hidden">
            <span
              className="block transition-transform duration-1000 ease-measure"
              style={{ transform: `translateY(${rolled ? -digit : 0}em)`, transitionDelay: `${i * 70}ms` }}
            >
              {DIGITS.map((d) => (
                <span key={d} className="block h-[1em]">
                  {d}
                </span>
              ))}
            </span>
          </span>
        )
      })}
    </span>
  )
}
