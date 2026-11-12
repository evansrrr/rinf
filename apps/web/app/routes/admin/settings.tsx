import { redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Button } from "@rinf/ui";
import { AUTH_SETTING_KEYS } from "@rinf/plugin-auth";
import { MODERATION_SETTING_KEYS } from "@rinf/plugin-admin";
import { COMMENT_SETTING_KEYS } from "@rinf/plugin-comments";
import { MARKDOWN_SETTING_KEYS } from "@rinf/plugin-markdown";
import { OAUTH_SETTING_KEYS } from "@rinf/plugin-oauth";
import {
  authSettings,
  commentSettings,
  markdownSettings,
  moderationSettings,
  oauthSettings,
  setSetting,
  themeMode,
} from "../../plugins.server";
import { requireSuperAdmin } from "./guards.server";

const INT_KEYS = [
  AUTH_SETTING_KEYS.verificationEmailMinuteMax,
  AUTH_SETTING_KEYS.verificationEmailDayMax,
  AUTH_SETTING_KEYS.verificationIpMinuteMax,
  AUTH_SETTING_KEYS.verificationIpHourMax,
  AUTH_SETTING_KEYS.loginMaxAttempts,
  AUTH_SETTING_KEYS.loginWindowMinutes,
] as const;

/**
 * Boolean feature flags toggled via checkboxes. Each maps a checkbox `name`
 * directly to its `SettingsStore` key. `auth.enabled` is intentionally absent:
 * it is a deployment-level master switch that gates plugin registration at
 * cold start, so it must not be toggled from the admin UI.
 */
const BOOLEAN_KEYS = [
  AUTH_SETTING_KEYS.anonymousPosting,
  AUTH_SETTING_KEYS.profileNickname,
  AUTH_SETTING_KEYS.profileBio,
  AUTH_SETTING_KEYS.profileAvatar,
  AUTH_SETTING_KEYS.profileAvatarCompression,
  AUTH_SETTING_KEYS.profileUserPage,
  AUTH_SETTING_KEYS.credentialPassword,
  AUTH_SETTING_KEYS.credentialEmail,
  AUTH_SETTING_KEYS.deletionPurgeContent,
  COMMENT_SETTING_KEYS.allowAnonymous,
] as const;

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);
  const [auth, moderation, comments, markdown, oauth, theme] = await Promise.all([
    authSettings(db),
    moderationSettings(db),
    commentSettings(db),
    markdownSettings(db),
    oauthSettings(db),
    themeMode(db),
  ]);
  return { auth, moderation, comments, markdown, oauth, theme };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireSuperAdmin(db, request);

  const formData = await request.formData();

  for (const key of [AUTH_SETTING_KEYS.verificationRateLimit, AUTH_SETTING_KEYS.loginRateLimit]) {
    await setSetting(db, key, formData.get(key) === "on" ? "true" : "false");
  }

  const themeValue = String(formData.get("theme_mode") ?? "system");
  await setSetting(db, "theme.mode", ["light", "dark", "system"].includes(themeValue) ? themeValue : "system");

  for (const key of BOOLEAN_KEYS) {
    await setSetting(db, key, formData.get(key) === "on" ? "true" : "false");
  }

  const tierValue = String(formData.get("avatar_compression_tier") ?? "medium");
  await setSetting(
    db,
    AUTH_SETTING_KEYS.profileAvatarCompressionTier,
    ["small", "medium", "large"].includes(tierValue) ? tierValue : "medium"
  );

  await setSetting(
    db,
    MODERATION_SETTING_KEYS.prePublishReview,
    formData.get("pre_publish_review") === "on" ? "true" : "false"
  );

  await setSetting(
    db,
    MARKDOWN_SETTING_KEYS.enabled,
    formData.get("markdown_enabled") === "on" ? "true" : "false"
  );

  for (const key of [OAUTH_SETTING_KEYS.github, OAUTH_SETTING_KEYS.google, OAUTH_SETTING_KEYS.oidc]) {
    await setSetting(db, key, formData.get(key) === "on" ? "true" : "false");
  }

  for (const key of INT_KEYS) {
    const value = String(formData.get(key) ?? "").trim();
    if (value !== "") await setSetting(db, key, value);
  }

  return redirect("/admin/settings");
}

function NumberField({
  label,
  name,
  defaultValue,
  hint,
}: {
  label: string;
  name: string;
  defaultValue: number;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-neutral-700">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="number"
        min={0}
        defaultValue={defaultValue}
        className="w-full rounded-md border border-neutral-300 px-3 py-2.5 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
      />
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
    </div>
  );
}

function ToggleField({
  name,
  label,
  checked,
  hint,
}: {
  name: string;
  label: string;
  checked: boolean;
  hint?: string;
}) {
  return (
    <div>
      <label className="flex items-center gap-2 text-sm text-neutral-700">
        <input
          type="checkbox"
          name={name}
          defaultChecked={checked}
          className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
        />
        {label}
      </label>
      {hint && <p className="mt-1 pl-6 text-xs text-neutral-500">{hint}</p>}
    </div>
  );
}

export default function Settings() {
  const { auth, moderation, comments, markdown, oauth, theme } = useLoaderData<typeof loader>();

  return (
    <section>
      <h2 className="text-lg font-semibold text-neutral-800">Site settings</h2>

      <form method="post" className="mt-4 space-y-8">
        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Appearance</h3>
          <p className="text-xs text-neutral-500">
            Site-wide theme. “System” follows each visitor’s operating-system preference.
          </p>
          <div className="flex gap-5">
            {(["light", "dark", "system"] as const).map((mode) => (
              <label
                key={mode}
                className="flex items-center gap-1.5 text-sm text-neutral-700 capitalize"
              >
                <input
                  type="radio"
                  name="theme_mode"
                  value={mode}
                  defaultChecked={theme === mode}
                  className="h-4 w-4 border-neutral-300 text-primary focus:ring-primary"
                />
                {mode}
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Posting & comments</h3>
          <ToggleField
            name={AUTH_SETTING_KEYS.anonymousPosting}
            label="Allow anonymous posting"
            checked={auth.anonymousPosting}
            hint="When off, users must sign in to create a post."
          />
          <ToggleField
            name={COMMENT_SETTING_KEYS.allowAnonymous}
            label="Allow anonymous comments"
            checked={comments.allowAnonymous}
            hint="When off, users must sign in to comment."
          />
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Profile fields</h3>
          <p className="text-xs text-neutral-500">
            Toggle which profile fields users can set. The username is always present.
          </p>
          <ToggleField
            name={AUTH_SETTING_KEYS.profileNickname}
            label="Display name"
            checked={auth.profile.nickname}
          />
          <ToggleField name={AUTH_SETTING_KEYS.profileBio} label="Bio" checked={auth.profile.bio} />
          <ToggleField
            name={AUTH_SETTING_KEYS.profileAvatar}
            label="Avatar"
            checked={auth.profile.avatar}
          />
          <ToggleField
            name={AUTH_SETTING_KEYS.profileAvatarCompression}
            label="Avatar compression"
            checked={auth.profile.avatarCompression}
            hint="Compress uploaded avatars to the tier selected below. Admin-controlled; users no longer choose."
          />
          <div>
            <p className="mb-1.5 text-sm text-neutral-700">Compression tier</p>
            <div className="flex gap-5">
              {(["small", "medium", "large"] as const).map((tier) => (
                <label
                  key={tier}
                  className="flex items-center gap-1.5 text-sm text-neutral-700 capitalize"
                >
                  <input
                    type="radio"
                    name="avatar_compression_tier"
                    value={tier}
                    defaultChecked={auth.profile.avatarCompressionTier === tier}
                    className="h-4 w-4 border-neutral-300 text-primary focus:ring-primary"
                  />
                  {tier}
                </label>
              ))}
            </div>
          </div>
          <ToggleField
            name={AUTH_SETTING_KEYS.profileUserPage}
            label="Public profile pages"
            checked={auth.profile.userPage}
            hint="When off, /users/:username pages return 404."
          />
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Credential methods</h3>
          <p className="text-xs text-neutral-500">
            Which sign-in methods are offered. OAuth / SSO providers are configured separately
            below. Disabling both still leaves anonymous posting available.
          </p>
          <ToggleField
            name={AUTH_SETTING_KEYS.credentialPassword}
            label="Username + password"
            checked={auth.credential.password}
            hint="When off, the password login form and password registration are hidden."
          />
          <ToggleField
            name={AUTH_SETTING_KEYS.credentialEmail}
            label="Email verification codes"
            checked={auth.credential.email}
            hint="Passwordless login via a one-time code sent to the user's email."
          />
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Email verification codes</h3>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name={AUTH_SETTING_KEYS.verificationRateLimit}
              defaultChecked={auth.verification.rateLimit}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            Enable rate limiting
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Max per email / minute"
              name={AUTH_SETTING_KEYS.verificationEmailMinuteMax}
              defaultValue={auth.verification.emailMinuteMax}
            />
            <NumberField
              label="Max per email / day"
              name={AUTH_SETTING_KEYS.verificationEmailDayMax}
              defaultValue={auth.verification.emailDayMax}
            />
            <NumberField
              label="Max per IP / minute"
              name={AUTH_SETTING_KEYS.verificationIpMinuteMax}
              defaultValue={auth.verification.ipMinuteMax}
            />
            <NumberField
              label="Max per IP / hour"
              name={AUTH_SETTING_KEYS.verificationIpHourMax}
              defaultValue={auth.verification.ipHourMax}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Password login</h3>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name={AUTH_SETTING_KEYS.loginRateLimit}
              defaultChecked={auth.login.rateLimit}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            Enable login rate limiting
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Max failed attempts"
              name={AUTH_SETTING_KEYS.loginMaxAttempts}
              defaultValue={auth.login.maxAttempts}
            />
            <NumberField
              label="Window (minutes)"
              name={AUTH_SETTING_KEYS.loginWindowMinutes}
              defaultValue={auth.login.windowMinutes}
            />
          </div>
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Moderation</h3>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="pre_publish_review"
              defaultChecked={moderation.prePublishReview}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            Require pre-publication review
          </label>
          <p className="text-xs text-neutral-500">
            When enabled, new posts are held for review and only published after a moderator
            approves them.
          </p>
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Account deletion</h3>
          <ToggleField
            name={AUTH_SETTING_KEYS.deletionPurgeContent}
            label="Delete posts & comments with the account"
            checked={auth.deletion.purgeContent}
            hint="When off, a deleted account's posts and comments are anonymized instead of removed."
          />
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">Markdown</h3>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="markdown_enabled"
              defaultChecked={markdown.enabled}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            Enable Markdown editor and rendering
          </label>
          <p className="text-xs text-neutral-500">
            When enabled, posts and comments are authored with a Markdown editor (with preview) and
            rendered as formatted HTML. Disabled keeps the plain-text editor.
          </p>
        </div>

        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5">
          <h3 className="text-base font-semibold text-neutral-800">OAuth / SSO login</h3>
          <p className="text-xs text-neutral-500">
            Each provider must also be configured with client credentials via Worker environment
            variables. Disabled by default.
          </p>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name={OAUTH_SETTING_KEYS.github}
              defaultChecked={oauth.github}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            GitHub (OAUTH_GITHUB_CLIENT_ID / SECRET)
          </label>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name={OAUTH_SETTING_KEYS.google}
              defaultChecked={oauth.google}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            Google (OAUTH_GOOGLE_CLIENT_ID / SECRET)
          </label>
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name={OAUTH_SETTING_KEYS.oidc}
              defaultChecked={oauth.oidc}
              className="h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
            />
            OpenID Connect SSO (OAUTH_OIDC_ISSUER / CLIENT_ID / SECRET)
          </label>
        </div>

        <Button type="submit">Save settings</Button>
      </form>
    </section>
  );
}
