import { describe, expect, it, vi } from 'vitest'
import { ApiError, getHistory, saveMeasurement, sha256Hex, SignedOutError, type ApiDeps } from './client'

function deps(response: Response | Error, token: string | null = 'id-token'): ApiDeps & { fetch: ReturnType<typeof vi.fn> } {
  const fetch = vi.fn(async () => {
    if (response instanceof Error) throw response
    return response
  })
  return { getIdToken: async () => token, fetch }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const PHOTO = {
  shoulderEdgePx: 1029,
  waistEdgePx: 577,
  shoulderJointPx: 690,
  hipJointPx: 364,
  torsoLengthPx: 905,
  armAngleDeg: 20,
}
const CHECK_IN = { photos: [PHOTO, PHOTO, PHOTO], methodVersion: '2026-10-posemask-v2' }

describe('API client', () => {
  it('sends the ID token in its own header to the same-origin API path', async () => {
    const d = deps(json(200, { baselineTimestamp: null, measurements: [] }))
    await getHistory(d)
    const [url, init] = d.fetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/measurements')
    const headers = init.headers as Record<string, string>
    expect(headers['x-liftlens-token']).toBe('id-token')
    // CloudFront overwrites Authorization with its own signature, so the token must not travel there.
    expect(headers.Authorization).toBeUndefined()
    expect(headers['x-amz-content-sha256']).toBeUndefined()
  })

  it('posts the check-in photos as JSON', async () => {
    const d = deps(json(201, { measurement: {}, score: {} }))
    await saveMeasurement(d, CHECK_IN)
    const [, init] = d.fetch.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual(CHECK_IN)
    // CloudFront needs the body's hash to sign a POST to the API.
    expect((init.headers as Record<string, string>)['x-amz-content-sha256']).toBe(await sha256Hex(init.body as string))
  })

  it('hashes a body as lowercase hex SHA-256', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('treats no token as signed out without calling the API', async () => {
    const d = deps(json(200, {}), null)
    await expect(getHistory(d)).rejects.toBeInstanceOf(SignedOutError)
    expect(d.fetch).not.toHaveBeenCalled()
  })

  it('treats 401 as signed out', async () => {
    await expect(getHistory(deps(json(401, { error: 'Token expired' })))).rejects.toBeInstanceOf(SignedOutError)
  })

  it('explains a 403, which AWS sends before the API runs, in plain words', async () => {
    const err = await getHistory(deps(json(403, { Message: 'Forbidden' }))).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.message).toBe("LiftLens isn't reachable right now. Try again later.")
  })

  it('turns 503 into a friendly busy message', async () => {
    const err = await getHistory(deps(json(503, { error: 'Service busy' }))).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.message).toMatch(/busy/)
  })

  it('passes through the API error message for 400', async () => {
    const err = await saveMeasurement(deps(json(400, { error: 'photos[0].waistEdgePx must be between 1 and 10000' })), CHECK_IN).catch((e) => e)
    expect(err.status).toBe(400)
    expect(err.message).toBe('photos[0].waistEdgePx must be between 1 and 10000')
  })

  it('explains network failures', async () => {
    const err = await getHistory(deps(new TypeError('Failed to fetch'))).catch((e) => e)
    expect(err.message).toMatch(/Can't reach LiftLens/)
  })
})
