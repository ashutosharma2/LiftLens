import { describe, expect, it } from "vitest";
import { CONTENT_SECURITY_POLICY, contentSecurityPolicy } from "../csp.ts";

const directives = Object.fromEntries(
  CONTENT_SECURITY_POLICY.split("; ").map((part) => {
    const [name, ...sources] = part.split(" ");
    return [name, sources];
  }),
);

describe("content security policy", () => {
  it("runs only the app's own scripts and WebAssembly, never inline code or eval", () => {
    expect(directives["script-src"]).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(CONTENT_SECURITY_POLICY).not.toContain("unsafe-inline");
    expect(Object.values(directives).flat()).not.toContain("'unsafe-eval'");
  });

  it("connects only to the API and Cognito, so MediaPipe's usage logger can't reach Google", () => {
    expect(directives["connect-src"]).toEqual(["'self'", "https://cognito-idp.ap-south-1.amazonaws.com"]);
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/google/);
  });

  it("falls back to the app's own address for everything else", () => {
    expect(directives["default-src"]).toEqual(["'self'"]);
    expect(directives["object-src"]).toEqual(["'none'"]);
  });

  it("is added to production builds only, as the first tag in the head", () => {
    const plugin = contentSecurityPolicy();
    expect(plugin.apply).toBe("build");
    const transform = plugin.transformIndexHtml as unknown as () => { attrs: Record<string, string>; injectTo: string }[];
    expect(transform()).toEqual([
      expect.objectContaining({
        attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
        injectTo: "head-prepend",
      }),
    ]);
  });
});
