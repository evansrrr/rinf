import { renderToReadableStream } from "react-dom/server";
import { ServerRouter } from "react-router";
import type { AppLoadContext, EntryContext } from "react-router";

/**
 * Headers applied to every rendered document.
 *
 * The CSP is deliberately only sent outside development: the Vite dev server
 * injects inline scripts and uses `eval` for HMR, which a strict policy would
 * block. `script-src` relies on a per-request nonce (generated in the Worker
 * entry and threaded through `ServerRouter`) instead of `'unsafe-inline'`, so an
 * injected `<script>` in user content has no way to execute.
 *
 * `img-src` allows any https origin because OAuth avatars are served directly
 * from the provider (GitHub, Google, arbitrary OIDC issuers). Everything else
 * stays same-origin.
 */
function documentHeaders(nonce: string, isDev: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };

  if (!isDev) {
    headers["Content-Security-Policy"] = [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ].join("; ");
  }

  return headers;
}

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  loadContext: AppLoadContext
) {
  const nonce = loadContext.nonce ?? "";

  const body = await renderToReadableStream(
    <ServerRouter context={routerContext} url={request.url} nonce={nonce} />,
    {
      signal: request.signal,
      nonce,
      onError(error: unknown) {
        responseStatusCode = 500;
        console.error(error);
      },
    }
  );

  responseHeaders.set("Content-Type", "text/html");
  for (const [name, value] of Object.entries(documentHeaders(nonce, import.meta.env.DEV))) {
    responseHeaders.set(name, value);
  }

  return new Response(body, {
    status: responseStatusCode,
    headers: responseHeaders,
  });
}
