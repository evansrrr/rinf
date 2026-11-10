import { redirect, useLoaderData, useSubmit } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Avatar, Button } from "@rinf/ui";
import { updateProfile } from "@rinf/plugin-auth";
import { authSettings, currentUser } from "../plugins.server";
import {
  AVATAR_TIERS,
  DEFAULT_AVATAR_TIER,
  compressImage,
  type AvatarTier,
} from "../lib/image";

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

  const formData = await request.formData();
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
  const [tier, setTier] = useState<AvatarTier>(DEFAULT_AVATAR_TIER);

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
      const chosenTier = settings.profile.avatarCompression ? tier : DEFAULT_AVATAR_TIER;
      const blob = await compressImage(file, chosenTier);
      formData.set("avatar", blob, "avatar.jpg");
    }
    submit(formData, { method: "post", encType: "multipart/form-data" });
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold text-neutral-900">Edit profile</h1>
      <p className="mt-1 text-sm text-neutral-600">@{user.username}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {settings.profile.avatar && (
          <div>
            <label className="mb-2 block text-sm font-medium text-neutral-700">Avatar</label>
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
                  className="block w-full text-sm text-neutral-600 file:mr-3 file:rounded-md file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-ink hover:file:bg-primary hover:file:text-white"
                />
                {settings.profile.avatarCompression && (
                  <fieldset className="mt-3">
                    <legend className="mb-1 text-xs font-medium text-neutral-500">
                      Compression
                    </legend>
                    <div className="flex gap-4">
                      {(Object.keys(AVATAR_TIERS) as AvatarTier[]).map((key) => (
                        <label key={key} className="flex items-center gap-1.5 text-sm text-neutral-700">
                          <input
                            type="radio"
                            name="tier"
                            value={key}
                            checked={tier === key}
                            onChange={() => setTier(key)}
                          />
                          {AVATAR_TIERS[key].label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>
            </div>
          </div>
        )}

        {settings.profile.nickname && (
          <div>
            <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Display name
            </label>
            <input
              id="display_name"
              name="display_name"
              defaultValue={user.displayName === user.username ? "" : user.displayName}
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        )}

        {settings.profile.bio && (
          <div>
            <label htmlFor="bio" className="mb-1.5 block text-sm font-medium text-neutral-700">
              Bio
            </label>
            <textarea
              id="bio"
              name="bio"
              rows={3}
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        )}

        <Button type="submit">Save changes</Button>
      </form>
    </main>
  );
}
