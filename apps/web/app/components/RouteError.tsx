import { isRouteErrorResponse, Link, useRouteError } from "react-router";

interface ErrorCopy {
  code: string;
  title: string;
  detail: string;
}

/**
 * Maps a thrown route error to user-facing copy. `throw new Response(...)` in a
 * loader reaches here as a route error response; anything else is a crash and
 * is reported as a 500 without leaking internals.
 */
function describe(error: unknown): ErrorCopy {
  if (isRouteErrorResponse(error)) {
    switch (error.status) {
      case 401:
        return {
          code: "401",
          title: "Sign in required",
          detail: "You need to be signed in to view this page.",
        };
      case 403:
        return {
          code: "403",
          title: "Access denied",
          detail: "Your account doesn't have permission to view this page.",
        };
      case 404:
        return {
          code: "404",
          title: "Page not found",
          detail: "This page doesn't exist, or it was removed.",
        };
      default:
        return {
          code: String(error.status),
          title: "Something went wrong",
          detail: error.statusText || "The request could not be completed.",
        };
    }
  }

  return {
    code: "500",
    title: "Something went wrong",
    detail: "An unexpected error occurred. Please try again in a moment.",
  };
}

/**
 * Shared error surface for route-level `ErrorBoundary` exports. Rendered inside
 * the page shell by layout boundaries, and wrapped in a full document by the
 * root boundary.
 */
export function RouteError() {
  const error = useRouteError();
  const { code, title, detail } = describe(error);
  const isDev = import.meta.env.DEV;

  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-lg border border-border bg-surface p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{code}</p>
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      <p className="text-sm text-ink-soft">{detail}</p>

      {isDev && !isRouteErrorResponse(error) && error instanceof Error && (
        <pre className="mt-2 w-full overflow-x-auto rounded-md bg-muted p-3 text-xs text-danger">
          {error.message}
        </pre>
      )}

      <div className="mt-2 flex items-center gap-4">
        <Link
          to="/"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
        >
          Back to home
        </Link>
        {/* An empty href resolves to the current URL, so this works as a plain
            full-page reload even when the document never hydrated — which is the
            case for the root boundary, whose scripts the CSP blocks. */}
        <a href="" className="text-sm text-ink-soft transition-colors hover:text-primary">
          Reload page
        </a>
      </div>
    </div>
  );
}
