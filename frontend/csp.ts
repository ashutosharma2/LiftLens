import type { Plugin } from 'vite'

/**
 * Content Security Policy for production builds (ADR-010): the browser may
 * load code and connect only where the app needs to. An injected script then
 * can't send the sign-in token anywhere, and MediaPipe's built-in usage
 * logger (odml.pa.googleapis.com) can't reach Google.
 *
 * If something legitimate is ever blocked, add that one source with its
 * reason; never widen a directive to 'unsafe-inline' or 'unsafe-eval'.
 */
const DIRECTIVES: Record<string, string[]> = {
  'default-src': ["'self'"],
  // MediaPipe compiles WebAssembly; neither it nor the app uses eval.
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  // The API at /api/* and Cognito sign-in, in the user pool's region (infra/data).
  'connect-src': ["'self'", 'https://cognito-idp.ap-south-1.amazonaws.com'],
  'style-src': ["'self'"],
  'font-src': ["'self'"],
  'img-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
}

export const CONTENT_SECURITY_POLICY = Object.entries(DIRECTIVES)
  .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
  .join('; ')

/**
 * Adds the policy as the first tag in the built page's head. Builds only: the
 * dev server adds inline scripts for live reloading, which the policy blocks.
 * A tag, not a header, because CloudFront's Free plan doesn't allow custom
 * response headers (ADR-010).
 */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'liftlens-content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  }
}
