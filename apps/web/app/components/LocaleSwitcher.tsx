import { Link, useLocation } from "react-router";
import { LOCALE_LABELS, LOCALE_SHORT_LABELS, nextLocale, useI18n } from "@rinf/i18n";

/**
 * Compact language toggle. One click switches to the other locale and comes
 * straight back to the current path.
 *
 * `reloadDocument` is deliberate: the switch sets a cookie through a resource
 * route, so a client-side navigation would keep the already-rendered tree in the
 * old language. A document load re-renders on the server with the new locale.
 */
export function LocaleSwitcher({ className = "" }: { className?: string }) {
  const { locale, t } = useI18n();
  const location = useLocation();
  const next = nextLocale(locale);
  const redirect = encodeURIComponent(`${location.pathname}${location.search}`);

  return (
    <Link
      to={`/locale/${next}?redirect=${redirect}`}
      reloadDocument
      hrefLang={next}
      lang={next}
      aria-label={t("common.language")}
      title={LOCALE_LABELS[next]}
      className={`flex h-9 min-w-9 items-center justify-center rounded-md border border-border-strong px-2 text-xs font-semibold text-ink-soft transition-colors hover:border-primary hover:text-primary ${className}`}
    >
      {LOCALE_SHORT_LABELS[next]}
    </Link>
  );
}
