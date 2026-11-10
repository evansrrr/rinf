import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { createVerificationCode, isValidEmail } from "@rinf/plugin-auth";
import { boot } from "../plugins.server";
import { sendVerificationCode } from "../email.server";

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  await boot(env.DB);

  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  if (!isValidEmail(email)) {
    return redirect("/login?error=invalid_email");
  }

  const { code } = await createVerificationCode(env.DB, email);
  try {
    await sendVerificationCode(email, code, env);
  } catch {
    return redirect(`/login?error=email_failed&email=${encodeURIComponent(email)}`);
  }

  return redirect(`/login?sent=1&email=${encodeURIComponent(email)}`);
}
