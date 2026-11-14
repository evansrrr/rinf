import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLoaderData } from "react-router";
import type { LinksFunction, LoaderFunctionArgs } from "react-router";
import { I18nProvider } from "@rinf/i18n";
import { Navbar } from "./components/Navbar";
import { RouteError } from "./components/RouteError";
import { SkipLink } from "./components/SkipLink";
import {
  authSettings,
  currentUser,
  themeMode,
  unreadNotificationCount,
  viewerFlags,
} from "./plugins.server";
import { csrfCookie, generateCsrfToken, readCsrfToken } from "./lib/csrf";
import { requestLocale } from "./lib/i18n.server";
import { rootMeta } from "./lib/meta";
import appStylesHref from "./app.css?url";

export const links: LinksFunction = () => [{ rel: "stylesheet", href: appStylesHref }];

export const meta = rootMeta;

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const [user, settings, theme] = await Promise.all([
    currentUser(db, request),
    authSettings(db),
    themeMode(db),
  ]);
  // One query for both privileged flags (see viewerFlags); the navbar needs them
  // to decide whether to show Moderation and Dashboard.
  const flags = user
    ? await viewerFlags(db, user.id)
    : { isAdmin: false, canModerate: false };
  const unreadCount = user ? await unreadNotificationCount(db, user.id) : 0;

  // CSRF: issue a token on first visit and mirror it into the loader payload.
  const existing = readCsrfToken(request);
  const csrf = existing ?? generateCsrfToken();
  const headers = new Headers({ "Content-Type": "application/json" });
  if (!existing) {
    const secure = new URL(request.url).protocol === "https:";
    headers.set("Set-Cookie", csrfCookie(csrf, secure));
  }

  // Resolved on the server so the first paint is already in the right language.
  const locale = requestLocale(request);

  return new Response(
    JSON.stringify({
      user,
      settings,
      isAdmin: flags.isAdmin,
      canModerate: flags.canModerate,
      theme,
      unreadCount,
      csrf,
      nonce: context.nonce,
      locale,
    }),
    { headers }
  );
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
  const { user, settings, isAdmin, canModerate, theme, unreadCount, nonce, locale } =
    useLoaderData<typeof loader>();

  return (
    <I18nProvider locale={locale}>
      <html lang={locale} data-theme={theme} suppressHydrationWarning>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <Meta />
          <Links nonce={nonce} />
          {/* Inline by necessity (it must run before first paint); the CSP nonce
              is what allows it under `script-src 'nonce-…'`. */}
          <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        </head>
        <body className="min-h-screen bg-canvas text-ink antialiased">
          <SkipLink />
          <Navbar
            user={user}
            settings={settings}
            isAdmin={isAdmin}
            canModerate={canModerate}
            unreadCount={unreadCount}
          />
          <Outlet />
          {/* Every script React Router emits (the inline context payload and the
              module entry) must carry the nonce or the policy blocks hydration. */}
          <ScrollRestoration nonce={nonce} />
          <Scripts nonce={nonce} />
        </body>
      </html>
    </I18nProvider>
  );
}

/**
 * Last-resort boundary. Route-level boundaries (in the layout routes) handle
 * child loader/action errors inside the shell; this one catches failures of the
 * root loader itself and therefore has to render the whole document.
 *
 * It renders no `<Scripts />` on purpose: the nonce reaches the layout through
 * loader data, which is unavailable when the root loader is what failed, so the
 * script bundle would be blocked by the CSP anyway. Everything here works
 * without JavaScript — the links below are plain navigations.
 */
export function ErrorBoundary() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Error · rinf</title>
        <Links />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <div className="px-4 py-16">
          <RouteError />
        </div>
      </body>
    </html>
  );
}
