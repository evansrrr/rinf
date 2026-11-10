import type { VerificationPurpose } from "@rinf/plugin-auth";

const PURPOSE_COPY: Record<VerificationPurpose, { subject: string; text: (code: string) => string }> = {
  login: {
    subject: "Your rinf login code",
    text: (code) => `Your login code is ${code}. It expires in 10 minutes.`,
  },
  bind_email: {
    subject: "Your rinf email verification code",
    text: (code) => `Your verification code is ${code}. It expires in 10 minutes.`,
  },
  reset_password: {
    subject: "Your rinf password reset code",
    text: (code) => `Your password reset code is ${code}. It expires in 10 minutes.`,
  },
};

/**
 * Sends a verification code email via the Resend API. When `RESEND_API_KEY` is
 * unset (e.g. local development), the code is logged instead so the flow can
 * still be exercised end-to-end without sending real mail.
 */
export async function sendVerificationCode(
  email: string,
  code: string,
  env: Env,
  purpose: VerificationPurpose
): Promise<void> {
  if (!env.RESEND_API_KEY) {
    console.log(`[auth] no RESEND_API_KEY set — ${purpose} code for ${email}: ${code}`);
    return;
  }

  const copy = PURPOSE_COPY[purpose];
  const from = env.RESEND_FROM ?? "rinf <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: email,
      subject: copy.subject,
      text: copy.text(code),
    }),
  });

  if (!response.ok) {
    throw new Error(`Resend request failed: ${response.status} ${await response.text()}`);
  }
}
