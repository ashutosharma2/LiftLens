// Client for the measurements API (docs/api.md). The browser only ever sends
// numbers; the user is identified by the Cognito ID token, never by the body.

export type ShoulderCheck = 'ok' | 'too_wide' | 'too_narrow'
export type ScoreStatus = 'baseline' | 'increased' | 'decreased' | 'no_clear_change' | 'flagged'

export interface Score {
  name: string
  value: number
  status: ScoreStatus
  formula: string
  inputs: Record<string, number>
  explanation: string
}

export interface Measurement {
  timestamp: string
  shoulderToWaist: number
  shoulderCheck: ShoulderCheck
  methodVersion: string
  isBaseline: boolean
}

export interface HistoryItem extends Measurement {
  score: Score
  /** Change since the previous ok check-in, scored by the server; null for the first. */
  sinceLast: Score | null
}

export interface History {
  /** Method of the most recent check-in; scores only compare check-ins of one method (ADR-007). */
  currentMethodVersion: string | null
  /** Baseline of the current method. */
  baselineTimestamp: string | null
  /** Mean arm angle of the current method's baseline photos; a check-in with a photo outside its tolerance is saved flagged (ADR-008, ADR-013). */
  baselineArmAngleDeg: number | null
  /** The server's noise threshold as a fraction (0.02 = ±2%). */
  noiseThreshold: number
  measurements: HistoryItem[]
}

/** One photo's numbers. The browser measures; the server computes ratios and checks from these. */
export interface PhotoIngredients {
  shoulderEdgePx: number
  waistEdgePx: number
  shoulderJointPx: number
  hipJointPx: number
  torsoLengthPx: number
  /** Upper arms' angle from straight down, in degrees: the pose, compared with the baseline's (ADR-008, ADR-013). */
  armAngleDeg: number
  /**
   * Stored so an arm-angle correction could score this photo later (ADR-013).
   * Optional in the API, so photos from older versions of the app still save.
   */
  leftArmAngleDeg?: number
  rightArmAngleDeg?: number
  leftShoulderHalfPx?: number
  rightShoulderHalfPx?: number
  torsoTiltDeg?: number
}

/** A check-in: several photos, averaged by the server (ADR-009). */
export interface CheckInBody {
  photos: PhotoIngredients[]
  methodVersion: string
}

/** The session has ended; the app should send the user to sign in. */
export class SignedOutError extends Error {}

/** A request failed with a message that is safe to show the user. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface ApiDeps {
  /** Current ID token, or null when signed out. */
  getIdToken: () => Promise<string | null>
  fetch: typeof fetch
}

const PATH = '/api/measurements'

/**
 * The sign-in token's header. CloudFront signs every request it forwards to
 * the API with AWS's signature, which overwrites Authorization (ADR-010).
 */
export const TOKEN_HEADER = 'x-liftlens-token'

/** Hex SHA-256 of a request body: CloudFront can only sign a POST to the API with it (ADR-010). */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function request<T>(deps: ApiDeps, init: RequestInit): Promise<T> {
  const token = await deps.getIdToken()
  if (!token) throw new SignedOutError()

  const headers: Record<string, string> = { ...(init.headers as Record<string, string>), [TOKEN_HEADER]: token }
  if (typeof init.body === 'string') headers['x-amz-content-sha256'] = await sha256Hex(init.body)

  let response: Response
  try {
    response = await deps.fetch(PATH, { ...init, headers })
  } catch {
    throw new ApiError(0, "Can't reach LiftLens. Check your connection and try again.")
  }

  if (response.status === 401) throw new SignedOutError()
  // Refused by AWS before the API runs: the request didn't come through CloudFront (ADR-010).
  if (response.status === 403) throw new ApiError(403, "LiftLens isn't reachable right now. Try again later.")
  if (response.status === 503) throw new ApiError(503, 'LiftLens is busy right now. Try again in a moment.')

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof body.error === 'string' ? body.error : 'Something went wrong. Try again.'
    throw new ApiError(response.status, message)
  }
  return body as T
}

export function getHistory(deps: ApiDeps): Promise<History> {
  return request<History>(deps, { method: 'GET' })
}

export function saveMeasurement(
  deps: ApiDeps,
  checkIn: CheckInBody,
): Promise<{ measurement: Measurement; score: Score; sinceLast: Score | null }> {
  return request(deps, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(checkIn),
  })
}
