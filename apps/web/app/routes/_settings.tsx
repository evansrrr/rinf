import { NavLink, Outlet } from "react-router";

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
      <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">Settings</h1>

      <nav className="mt-4 flex flex-wrap gap-1 border-b border-neutral-200 dark:border-neutral-800">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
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
