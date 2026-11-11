import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { adminListRoles, adminPendingPosts, moderationSettings } from "../../plugins.server";

export async function loader({ context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const [roles, pending, moderation] = await Promise.all([
    adminListRoles(db),
    adminPendingPosts(db),
    moderationSettings(db),
  ]);
  return { roleCount: roles.length, pendingCount: pending.length, moderation };
}

export default function AdminIndex() {
  const { roleCount, pendingCount, moderation } = useLoaderData<typeof loader>();

  return (
    <section>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-neutral-200 bg-white p-5">
          <p className="text-3xl font-bold text-neutral-900">{roleCount}</p>
          <p className="mt-1 text-sm text-neutral-600">Identity groups</p>
          <Link to="/admin/roles" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            Manage roles
          </Link>
        </div>

        <div className="rounded-lg border border-neutral-200 bg-white p-5">
          <p className="text-3xl font-bold text-neutral-900">{pendingCount}</p>
          <p className="mt-1 text-sm text-neutral-600">Posts awaiting review</p>
          <Link to="/moderation" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            Review queue
          </Link>
        </div>

        <div className="rounded-lg border border-neutral-200 bg-white p-5">
          <p className="text-3xl font-bold text-neutral-900">
            {moderation.prePublishReview ? "On" : "Off"}
          </p>
          <p className="mt-1 text-sm text-neutral-600">Pre-publication review</p>
          <Link to="/admin/settings" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
            Change
          </Link>
        </div>
      </div>
    </section>
  );
}
