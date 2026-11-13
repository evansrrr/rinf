import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLoaderData } from "react-router";
import type { LinksFunction, LoaderFunctionArgs } from "react-router";
import { Navbar } from "./components/Navbar";
import {
  authSettings,
  currentUser,
  superAdmin,
  themeMode,
  unreadNotificationCount,
} from "./plugins.server";
import { csrfCookie, generateCsrfToken, readCsrfToken } from "./lib/csrf";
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
  const unreadCount = user ? await unreadNotificationCount(db, user.id) : 0;

  // CSRF: issue a token on first visit and mirror it into the loader payload.
  const existing = readCsrfToken(request);
  const csrf = existing ?? generateCsrfToken();
  const headers = new Headers({ "Content-Type": "application/json" });
  if (!existing) {
    const secure = new URL(request.url).protocol === "https:";
    headers.set("Set-Cookie", csrfCookie(csrf, secure));
  }

  return new Response(JSON.stringify({ user, settings, isAdmin, theme, unreadCount, csrf }), {
    headers,
  });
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
  const { user, settings, isAdmin, theme, unreadCount } = useLoaderData<typeof loader>();

  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <Navbar user={user} settings={settings} isAdmin={isAdmin} unreadCount={unreadCount} />
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
