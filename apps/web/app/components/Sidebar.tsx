import { Link } from "react-router";
import { useT } from "@rinf/i18n";

export function Sidebar() {
  const t = useT();

  return (
    <div className="space-y-4">
      <section className="rounded-lg bg-primary p-5 text-white shadow-sm">
        <h2 className="text-lg font-bold">{t("sidebar.joinTitle")}</h2>
        <p className="mt-2 text-sm text-white/80">{t("sidebar.joinBody")}</p>
        <Link
          to="/posts/new"
          className="mt-4 block rounded-md bg-surface px-4 py-2 text-center text-sm font-medium text-primary transition-colors hover:bg-muted"
        >
          {t("sidebar.joinCta")}
        </Link>
      </section>

      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-bold text-ink">{t("sidebar.aboutTitle")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t("sidebar.aboutBody")}</p>
      </section>
    </div>
  );
}
