import { redirect } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { localeCookie, safeRedirect } from "../lib/i18n.server";
import { isLocale } from "@rinf/i18n";

/**
 * Resource route: `GET /locale/:locale?redirect=<path>`.
 *
 * Switching language is a preference change, so it stays a plain GET that any
 * link can point at (no CSRF surface, nothing else mutates). It writes the
 * cookie and redirects back to where the visitor was; the caller uses
 * `reloadDocument` so the page is rendered again on the server in the new
 * language instead of being re-fetched into the old tree.
 */
export async function loader({ params, request }: LoaderFunctionArgs) {
  const locale = params.locale ?? "";
  if (!isLocale(locale)) {
    throw new Response("Not Found", { status: 404 });
  }

  const url = new URL(request.url);
  const target = safeRedirect(url.searchParams.get("redirect"));
  const secure = url.protocol === "https:";

  return redirect(target, {
    headers: { "Set-Cookie": localeCookie(locale, secure) },
  });
}
