import { Link, useLocation, useSearchParams } from "react-router";
import { useT } from "@rinf/i18n";

export interface PaginationProps {
  page: number;
  hasMore: boolean;
}

/**
 * Prev/next pager built from links, so paging works without JavaScript and every
 * page has its own URL (shareable, and the back button behaves). Other query
 * parameters — e.g. `q` on search — are preserved.
 */
export function Pagination({ page, hasMore }: PaginationProps) {
  const t = useT();
  const location = useLocation();
  const [params] = useSearchParams();

  if (page === 1 && !hasMore) return null;

  function href(target: number): string {
    const next = new URLSearchParams(params);
    if (target <= 1) next.delete("page");
    else next.set("page", String(target));
    const query = next.toString();
    return query ? `${location.pathname}?${query}` : location.pathname;
  }

  const linkClass =
    "rounded-md border border-border-strong px-4 py-2 text-sm font-medium text-ink-soft transition-colors hover:border-primary hover:text-primary";
  const disabledClass =
    "rounded-md border border-border px-4 py-2 text-sm font-medium text-ink-faint";

  return (
    <nav className="mt-6 flex items-center justify-between gap-4">
      {page > 1 ? (
        <Link to={href(page - 1)} rel="prev" className={linkClass}>
          {t("home.previous")}
        </Link>
      ) : (
        <span className={disabledClass} aria-disabled="true">
          {t("home.previous")}
        </span>
      )}

      <span className="text-sm text-ink-muted">{t("home.page", { page })}</span>

      {hasMore ? (
        <Link to={href(page + 1)} rel="next" className={linkClass}>
          {t("home.next")}
        </Link>
      ) : (
        <span className={disabledClass} aria-disabled="true">
          {t("home.next")}
        </span>
      )}
    </nav>
  );
}
