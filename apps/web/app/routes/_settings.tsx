import { NavLink, Outlet } from "react-router";
import { useT } from "@rinf/i18n";
import type { MessageKey } from "@rinf/i18n";
import { RouteError } from "../components/RouteError";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("settings.title");

const TABS: Array<{ to: string; labelKey: MessageKey }> = [
  { to: "/settings/profile", labelKey: "settings.tab.profile" },
  { to: "/settings/email", labelKey: "settings.tab.email" },
  { to: "/settings/password", labelKey: "settings.tab.password" },
  { to: "/settings/sessions", labelKey: "settings.tab.sessions" },
  { to: "/settings/account", labelKey: "settings.tab.account" },
];

export default function SettingsLayout() {
  const t = useT();

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">{t("settings.title")}</h1>

      <nav className="mt-4 flex flex-wrap gap-1 border-b border-border">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-ink"
              }`
            }
          >
            {t(tab.labelKey)}
          </NavLink>
        ))}
      </nav>

      <div className="mt-6">
        <Outlet />
      </div>
    </main>
  );
}

/** Settings pages redirect to /login when signed out; anything else renders here. */
export function ErrorBoundary() {
  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-16">
      <RouteError />
    </main>
  );
}
