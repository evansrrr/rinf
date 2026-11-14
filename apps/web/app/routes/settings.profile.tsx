import { redirect, useActionData, useLoaderData, useSubmit } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useT } from "@rinf/i18n";
import { Avatar, Button, Field, Input, Textarea } from "@rinf/ui";
import { updateProfile } from "@rinf/plugin-auth";
import { authSettings, currentUser } from "../plugins.server";
import { compressImage } from "../lib/image";
import { avatarKeyFromUrl, isOwnAvatarUrl, validateAvatar } from "../lib/image.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";
import { authErrorMessage } from "../lib/auth-errors";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  const settings = await authSettings(db);

  // R2 is an optional binding; without it the avatar field is not offered at all
  // rather than failing on submit.
  const avatarAvailable = Boolean(context.cloudflare.env.AVATARS) && settings.profile.avatar;

  return { user, settings, avatarAvailable };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const env = context.cloudflare.env;
  const user = await currentUser(env.DB, request);
  if (!user) throw redirect("/login");
  const settings = await authSettings(env.DB);

  const formData = await requireCsrf(request);
  const displayName = String(formData.get("display_name") ?? "").trim() || null;
  const bio = String(formData.get("bio") ?? "").trim() || null;

  let avatarUrl: string | null | undefined;
  const avatar = formData.get("avatar");

  if (avatar instanceof File && avatar.size > 0) {
    const bucket = env.AVATARS as R2Bucket | undefined;
    if (!bucket) {
      return { error: "avatar_disabled" };
    }

    // The browser compresses the image, but that is a client-side convenience —
    // size and the actual file type are enforced here.
    const checked = await validateAvatar(avatar);
    if (!checked.ok) {
      return {
        error:
          checked.reason === "too_large"
            ? "That image is larger than 2 MB."
            : "That file is not a JPEG, PNG or WebP image.",
      };
    }

    const key = `${user.id}/${Date.now()}.${checked.image.extension}`;
    await bucket.put(key, avatar.stream(), {
      httpMetadata: { contentType: checked.image.contentType },
    });
    avatarUrl = `/avatars/${key}`;

    // Drop the previous file so repeated edits do not accumulate in the bucket.
    if (isOwnAvatarUrl(user.avatarUrl, user.id)) {
      await bucket.delete(avatarKeyFromUrl(user.avatarUrl));
    }
  }

  await updateProfile(env.DB, user.id, {
    displayName: settings.profile.nickname ? displayName : undefined,
    bio: settings.profile.bio ? bio : undefined,
    avatarUrl,
  });

  return redirect(`/users/${user.username}`);
}

export default function ProfileSettings() {
  const { user, settings, avatarAvailable } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const t = useT();
  const error = authErrorMessage(t, actionData?.error);
  const submit = useSubmit();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    if (preview) {
      URL.revokeObjectURL(preview);
      setPreview(null);
    }
    if (selected) setPreview(URL.createObjectURL(selected));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (file) {
      const blob = await compressImage(file, settings.profile.avatarCompressionTier);
      formData.set("avatar", blob, "avatar.jpg");
    }
    submit(formData, { method: "post", encType: "multipart/form-data" });
  }

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">{t("auth.profile.title")}</h2>
      <p className="mt-1 text-sm text-ink-soft">@{user.username}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <CsrfField />
        {avatarAvailable && (
          <div>
            <label className="mb-2 block text-sm font-medium text-ink-soft">
              {t("auth.profile.avatar")}
            </label>
            <div className="flex items-center gap-4">
              <Avatar
                name={user.displayName}
                src={preview ?? user.avatarUrl ?? undefined}
                size="lg"
              />
              <div className="flex-1">
                <input
                  type="file"
                  name="avatar"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="block w-full text-sm text-ink-soft file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-ink file:transition-colors hover:file:bg-primary hover:file:text-white"
                />
                <p className="mt-1 text-xs text-ink-faint">{t("auth.profile.avatarHint")}</p>
              </div>
            </div>
          </div>
        )}

        {settings.profile.nickname && (
          <Field label={t("auth.profile.displayName")} htmlFor="display_name">
            <Input
              id="display_name"
              name="display_name"
              defaultValue={user.displayName === user.username ? "" : user.displayName}
            />
          </Field>
        )}

        {settings.profile.bio && (
          <Field label={t("auth.profile.bio")} htmlFor="bio">
            <Textarea id="bio" name="bio" rows={3} />
          </Field>
        )}

        {error && <p className="text-sm text-danger" role="alert">{error}</p>}

        <Button type="submit">{t("auth.profile.save")}</Button>
      </form>
    </section>
  );
}
