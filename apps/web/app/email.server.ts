/**
 * Sends a verification code email via the Resend API. When `RESEND_API_KEY` is
 * unset (e.g. local development), the code is logged instead so the flow can
 * still be exercised end-to-end without sending real mail.
 */
export async function sendVerificationCode(email: string, code: string, env: Env): Promise<void> {
  if (!env.RESEND_API_KEY) {
    console.log(`[auth] no RESEND_API_KEY set — verification code for ${email}: ${code}`);
    return;
  }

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
      subject: "Your rinf verification code",
      text: `Your verification code is ${code}. It expires in 10 minutes.`,
    }),
  });

  if (!response.ok) {
    throw new Error(`Resend request failed: ${response.status} ${await response.text()}`);
  }
}
