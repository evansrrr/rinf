import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLoaderData } from "react-router";
import type { LinksFunction, LoaderFunctionArgs } from "react-router";
import { Navbar } from "./components/Navbar";
import { authSettings, currentUser, superAdmin, themeMode } from "./plugins.server";
import appStylesHref from "./app.css?url";

export const links: LinksFunction = () => [{ rel: "stylesheet", href: appStylesHref }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const [user, settings, theme] = await Promise.all([
    currentUser(db, request),
    authSettings(db),
    themeMode(db),
  ]);
  const isAdmin = user ? await superAdmin(db, user.id) : false;
  return { user, settings, isAdmin, theme };
}

// Runs before first paint to avoid a flash of the wrong theme. Reads the
// site-wide `data-theme` (light | dark | system) and resolves `system`
// against the OS preference, keeping in sync when it changes.
const themeInitScript = `(function () {
  var el = document.documentElement;
  var mode = el.getAttribute('data-theme');
  function apply() {
    var dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    el.classList.toggle('dark', dark);
  }
  apply();
  if (mode === 'system') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply);
  }
})();`;

export default function App() {
  const { user, settings, isAdmin, theme } = useLoaderData<typeof loader>();

  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-canvas text-neutral-900 antialiased dark:bg-neutral-950 dark:text-neutral-100">
        <Navbar user={user} settings={settings} isAdmin={isAdmin} />
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
