import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { useT } from "@rinf/i18n";
import type { MessageKey } from "@rinf/i18n";

interface ErrorCopy {
  code: string;
  titleKey: MessageKey;
  bodyKey: MessageKey;
}

/**
 * Maps a thrown route error to copy. `throw new Response(...)` in a loader
 * reaches here as a route error response; anything else is a crash and is
 * reported as a 500 without leaking internals.
 */
function describe(error: unknown): ErrorCopy {
  if (isRouteErrorResponse(error)) {
    switch (error.status) {
      case 401:
        return { code: "401", titleKey: "error.401Title", bodyKey: "error.401Body" };
      case 403:
        return { code: "403", titleKey: "error.403Title", bodyKey: "error.403Body" };
      case 404:
        return { code: "404", titleKey: "error.404Title", bodyKey: "error.404Body" };
      default:
        return {
          code: String(error.status),
          titleKey: error.status >= 500 ? "error.500Title" : "error.otherTitle",
          bodyKey: error.status >= 500 ? "error.500Body" : "error.otherBody",
        };
    }
  }

  return { code: "500", titleKey: "error.500Title", bodyKey: "error.500Body" };
}

/**
 * Shared error surface for route-level `ErrorBoundary` exports. Rendered inside
 * the page shell by layout boundaries, and wrapped in a full document by the
 * root boundary.
 */
export function RouteError() {
  const t = useT();
  const error = useRouteError();
  const { code, titleKey, bodyKey } = describe(error);
  const isDev = import.meta.env.DEV;

  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-lg border border-border bg-surface p-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{code}</p>
      <h1 className="text-2xl font-bold text-ink">{t(titleKey)}</h1>
      <p className="text-sm text-ink-soft">{t(bodyKey)}</p>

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
          {t("common.backHome")}
        </Link>
        {/* An empty href resolves to the current URL, so this works as a plain
            full-page reload even when the document never hydrated — which is the
            case for the root boundary, whose scripts the CSP blocks. */}
        <a href="" className="text-sm text-ink-soft transition-colors hover:text-primary">
          {t("common.reload")}
        </a>
      </div>
    </div>
  );
}
