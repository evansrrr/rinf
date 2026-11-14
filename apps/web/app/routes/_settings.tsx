import { NavLink, Outlet } from "react-router";
import { RouteError } from "../components/RouteError";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("Settings");

const links = [
  { to: "/settings/profile", label: "Profile" },
  { to: "/settings/email", label: "Email" },
  { to: "/settings/password", label: "Password" },
  { to: "/settings/sessions", label: "Sessions" },
  { to: "/settings/account", label: "Account" },
];

export default function SettingsLayout() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Settings</h1>

      <nav className="mt-4 flex flex-wrap gap-1 border-b border-border">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-ink"
              }`
            }
          >
            {link.label}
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
    <main className="mx-auto max-w-2xl px-4 py-16">
      <RouteError />
    </main>
  );
}
