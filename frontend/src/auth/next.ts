/**
 * Where to go after signing in. Only paths inside the app are accepted, so a
 * crafted link like /signin?next=//evil.example can't send anyone elsewhere.
 */
export function safeNext(next: string | null): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/'
}
