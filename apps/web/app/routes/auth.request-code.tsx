import { requireCsrf } from "../lib/csrf";
import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import {
  checkVerificationRateLimit,
  clientIp,
  createVerificationCode,
  isValidEmail,
  isVerificationPurpose,
  recordVerificationRequest,
  type VerificationPurpose,
} from "@rinf/plugin-auth";
import { authSettings, boot } from "../plugins.server";
import { sendVerificationCode } from "../email.server";

const PURPOSE_REDIRECT: Record<VerificationPurpose, string> = {
  login: "/login",
  bind_email: "/settings/email",
  reset_password: "/auth/reset-password",
};

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  await boot(env.DB);

  const formData = await requireCsrf(request);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const rawPurpose = String(formData.get("purpose") ?? "login");
  const purpose: VerificationPurpose = isVerificationPurpose(rawPurpose) ? rawPurpose : "login";

  if (!isValidEmail(email)) {
    return redirect(`${PURPOSE_REDIRECT[purpose]}?error=invalid_email`);
  }

  const settings = await authSettings(env.DB);
  // Email login is a deployer-togglable credential method; gate the login
  // purpose here too so it cannot be reached by posting directly.
  if (purpose === "login" && !settings.credential.email) {
    return redirect("/login");
  }

  if (settings.verification.rateLimit) {
    const ip = clientIp(request);
    const limit = await checkVerificationRateLimit(env.DB, email, ip, {
      emailMinuteMax: settings.verification.emailMinuteMax,
      emailDayMax: settings.verification.emailDayMax,
      ipMinuteMax: settings.verification.ipMinuteMax,
      ipHourMax: settings.verification.ipHourMax,
    });
    if (!limit.ok) {
      return redirect(
        `${PURPOSE_REDIRECT[purpose]}?error=rate_limited&retry_after=${limit.retryAfterSeconds ?? 60}`
      );
    }
    await recordVerificationRequest(env.DB, email, ip, purpose);
  }

  const { code } = await createVerificationCode(env.DB, email, purpose);
  try {
    await sendVerificationCode(email, code, env, purpose);
  } catch {
    return redirect(`${PURPOSE_REDIRECT[purpose]}?error=email_failed&email=${encodeURIComponent(email)}`);
  }

  return redirect(`${PURPOSE_REDIRECT[purpose]}?sent=1&email=${encodeURIComponent(email)}`);
}
