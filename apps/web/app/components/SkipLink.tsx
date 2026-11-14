import { useT } from "@rinf/i18n";

/**
 * First focusable element on the page. Keyboard and screen-reader users can jump
 * past the navbar straight to the content; it stays visually hidden until
 * focused, so it costs nothing for mouse users.
 */
export function SkipLink() {
  const t = useT();

  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary focus:shadow-lg"
    >
      {t("common.skipToContent")}
    </a>
  );
}
