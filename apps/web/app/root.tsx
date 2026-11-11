import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLoaderData } from "react-router";
import type { LinksFunction, LoaderFunctionArgs } from "react-router";
import { Navbar } from "./components/Navbar";
import { authSettings, currentUser, superAdmin } from "./plugins.server";
import appStylesHref from "./app.css?url";

export const links: LinksFunction = () => [{ rel: "stylesheet", href: appStylesHref }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const [user, settings] = await Promise.all([currentUser(db, request), authSettings(db)]);
  const isAdmin = user ? await superAdmin(db, user.id) : false;
  return { user, settings, isAdmin };
}

export default function App() {
  const { user, settings, isAdmin } = useLoaderData<typeof loader>();

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen bg-canvas text-neutral-900 antialiased">
        <Navbar user={user} settings={settings} isAdmin={isAdmin} />
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
