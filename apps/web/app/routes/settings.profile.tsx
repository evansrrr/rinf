import { redirect, useLoaderData, useSubmit } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Avatar, Button, Field, Input, Textarea } from "@rinf/ui";
import { updateProfile } from "@rinf/plugin-auth";
import { authSettings, currentUser } from "../plugins.server";
import { compressImage } from "../lib/image";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");
  const settings = await authSettings(db);
  return { user, settings };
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
    const key = `${user.id}/${Date.now()}.jpg`;
    await env.AVATARS.put(key, avatar.stream(), {
      httpMetadata: { contentType: "image/jpeg" },
    });
    avatarUrl = `/avatars/${key}`;
  }

  await updateProfile(env.DB, user.id, {
    displayName: settings.profile.nickname ? displayName : undefined,
    bio: settings.profile.bio ? bio : undefined,
    avatarUrl,
  });

  return redirect(`/users/${user.username}`);
}

export default function ProfileSettings() {
  const { user, settings } = useLoaderData<typeof loader>();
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
      <h2 className="text-lg font-semibold text-ink">Edit profile</h2>
      <p className="mt-1 text-sm text-ink-soft">@{user.username}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <CsrfField />
        {settings.profile.avatar && (
          <div>
            <label className="mb-2 block text-sm font-medium text-ink-soft">Avatar</label>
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
                  accept="image/*"
                  onChange={handleFileChange}
                  className="block w-full text-sm text-ink-soft file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-ink file:transition-colors hover:file:bg-primary hover:file:text-white"
                />
              </div>
            </div>
          </div>
        )}

        {settings.profile.nickname && (
          <Field label="Display name" htmlFor="display_name">
            <Input
              id="display_name"
              name="display_name"
              defaultValue={user.displayName === user.username ? "" : user.displayName}
            />
          </Field>
        )}

        {settings.profile.bio && (
          <Field label="Bio" htmlFor="bio">
            <Textarea id="bio" name="bio" rows={3} />
          </Field>
        )}

        <Button type="submit">Save changes</Button>
      </form>
    </section>
  );
}
