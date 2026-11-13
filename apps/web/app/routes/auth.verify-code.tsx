import { requireCsrf } from "../lib/csrf";
import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import {
  consumeVerificationCode,
  createSession,
  getOrCreateUserByEmail,
  sessionCookie,
} from "@rinf/plugin-auth";
import { boot } from "../plugins.server";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await boot(db);

  const formData = await requireCsrf(request);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").trim();

  const valid = await consumeVerificationCode(db, email, code);
  if (!valid) {
    return redirect(`/login?error=invalid_code&email=${encodeURIComponent(email)}`);
  }

  const user = await getOrCreateUserByEmail(db, email);
  const token = await createSession(db, user.id);
  const secure = new URL(request.url).protocol === "https:";
  return redirect("/", {
    headers: { "Set-Cookie": sessionCookie(token, secure, SESSION_MAX_AGE_SECONDS) },
  });
}
