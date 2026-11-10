import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { deleteSession, sessionCookie } from "@rinf/plugin-auth";
import { boot } from "../plugins.server";

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await boot(db);
  await deleteSession(db, request);

  const secure = new URL(request.url).protocol === "https:";
  return redirect("/", {
    headers: { "Set-Cookie": sessionCookie("", secure, 0) },
  });
}
