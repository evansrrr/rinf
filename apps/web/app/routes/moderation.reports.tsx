import { redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { CommentRepository } from "@rinf/plugin-comments";
import { Button } from "@rinf/ui";
import {
  adminDismissReport,
  adminPendingReports,
  adminResolveReport,
  notifyPostRemoved,
  usersById,
} from "../plugins.server";
import { requireModerator } from "./admin/guards.server";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("admin.nav.reports");
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireModerator(db, request);

  const reports = await adminPendingReports(db);

  const reporterIds = reports.map((r) => r.reporter_id).filter((id): id is string => Boolean(id));
  const reporters = await usersById(db, [...new Set(reporterIds)]);

  const targets = new Map<string, { title: string; link: string }>();
  for (const report of reports) {
    if (report.target_type === "post") {
      const post = await new PostRepository(db).get(report.target_id);
      targets.set(report.id, {
        title: post?.title ?? "(deleted post)",
        link: `/posts/${report.target_id}`,
      });
    } else {
      const comment = await new CommentRepository(db).findById(report.target_id);
      targets.set(report.id, {
        title: comment?.content.slice(0, 140) ?? "(deleted comment)",
        link: comment ? `/posts/${comment.post_id}` : "/",
      });
    }
  }

  return {
    reports,
    reporters: Object.fromEntries(reporters),
    targets: Object.fromEntries(targets),
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireModerator(db, request);

  const formData = await requireCsrf(request);
  const intent = String(formData.get("intent") ?? "");
  const reportId = String(formData.get("report_id") ?? "");
  const targetType = String(formData.get("target_type") ?? "");
  const targetId = String(formData.get("target_id") ?? "");

  if (reportId && targetType && targetId) {
    if (intent === "resolve") {
      if (targetType === "post") {
        const post = await new PostRepository(db).get(targetId);
        await new PostRepository(db).softDelete(targetId);
        await notifyPostRemoved(db, {
          postId: targetId,
          postAuthorId: post?.author_id ?? null,
        });
      } else if (targetType === "comment") {
        await new CommentRepository(db).delete(targetId);
      }
      await adminResolveReport(db, reportId);
    } else if (intent === "dismiss") {
      await adminDismissReport(db, reportId);
    }
  }

  return redirect("/moderation/reports");
}

export default function ModerationReports() {
  const { reports, reporters, targets } = useLoaderData<typeof loader>();

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Reports</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Review user reports. Reported content stays visible until you act — removing it is your
        decision after review, or dismiss the report to keep the content.
      </p>

      {reports.length === 0 ? (
        <p className="mt-6 text-sm text-ink-muted">No pending reports.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {reports.map((report) => {
            const target = targets[report.id];
            const reporter = report.reporter_id ? reporters[report.reporter_id] : undefined;
            return (
              <li key={report.id} className="rounded-lg border border-border bg-surface p-5">
                <p className="text-xs text-ink-muted">
                  Reported {report.target_type} · by{" "}
                  {reporter ? `@${reporter.username}` : "Anonymous"} ·{" "}
                  {new Date(report.created_at).toLocaleString("en-US")}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">
                  “{target?.title ?? "(content missing)"}”
                </p>
                <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-ink-soft">
                  Reason: {report.reason}
                </p>

                <div className="mt-3">
                  <a
                    href={target?.link ?? "/"}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    View content →
                  </a>
                </div>

                <form method="post" className="mt-4 flex items-center gap-3">
                  <CsrfField />
                  <input type="hidden" name="report_id" value={report.id} />
                  <input type="hidden" name="target_type" value={report.target_type} />
                  <input type="hidden" name="target_id" value={report.target_id} />
                  <Button type="submit" name="intent" value="resolve">
                    Remove content
                  </Button>
                  <Button type="submit" name="intent" value="dismiss" variant="secondary">
                    Dismiss
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
