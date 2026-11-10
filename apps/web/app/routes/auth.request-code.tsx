import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import {
  createVerificationCode,
  isValidEmail,
  isVerificationPurpose,
  type VerificationPurpose,
} from "@rinf/plugin-auth";
import { boot } from "../plugins.server";
import { sendVerificationCode } from "../email.server";

const PURPOSE_REDIRECT: Record<VerificationPurpose, string> = {
  login: "/login",
  bind_email: "/settings/email",
  reset_password: "/auth/reset-password",
};

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  await boot(env.DB);

  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const rawPurpose = String(formData.get("purpose") ?? "login");
  const purpose: VerificationPurpose = isVerificationPurpose(rawPurpose) ? rawPurpose : "login";

  if (!isValidEmail(email)) {
    return redirect(`${PURPOSE_REDIRECT[purpose]}?error=invalid_email`);
  }

  const { code } = await createVerificationCode(env.DB, email, purpose);
  try {
    await sendVerificationCode(email, code, env, purpose);
  } catch {
    return redirect(`${PURPOSE_REDIRECT[purpose]}?error=email_failed&email=${encodeURIComponent(email)}`);
  }

  return redirect(`${PURPOSE_REDIRECT[purpose]}?sent=1&email=${encodeURIComponent(email)}`);
}
