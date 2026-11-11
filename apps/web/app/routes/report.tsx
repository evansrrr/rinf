import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { CommentRepository } from "@rinf/plugin-comments";
import { Button } from "@rinf/ui";
import type { ReportTargetType } from "@rinf/plugin-admin";
import { adminCreateReport, currentUser } from "../plugins.server";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const id = url.searchParams.get("id") ?? "";
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  if (type !== "post" && type !== "comment") {
    throw new Response("Bad Request", { status: 400 });
  }

  let title = "";
  let backTo = "/";
  if (type === "post") {
    const post = await new PostRepository(db).get(id);
    if (!post) throw new Response("Not Found", { status: 404 });
    title = post.title;
    backTo = `/posts/${post.id}`;
  } else {
    const comment = await new CommentRepository(db).findById(id);
    if (!comment) throw new Response("Not Found", { status: 404 });
    title = comment.content.slice(0, 120);
    backTo = `/posts/${comment.post_id}`;
  }

  return { type, id, title, backTo };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await request.formData();
  const type = String(formData.get("type") ?? "") as ReportTargetType;
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const backTo = String(formData.get("back_to") ?? "/");

  if ((type !== "post" && type !== "comment") || !id || !reason) {
    return { error: "Please provide a reason for the report." };
  }

  await adminCreateReport(db, { targetType: type, targetId: id, reporterId: user.id, reason });
  return redirect(`${backTo}?reported=1`);
}

export default function Report() {
  const { type, id, title, backTo } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-neutral-900">Report {type}</h1>
      <p className="mt-2 truncate text-sm text-neutral-600">“{title}”</p>

      <form method="post" className="mt-6 space-y-4">
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="back_to" value={backTo} />

        <div>
          <label htmlFor="reason" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Reason
          </label>
          <textarea
            id="reason"
            name="reason"
            rows={4}
            required
            placeholder="Why are you reporting this?"
            className="w-full rounded-md border border-neutral-300 px-3 py-2.5 placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {actionData && "error" in actionData && (
          <p className="text-sm text-red-600">{actionData.error}</p>
        )}

        <Button type="submit">Submit report</Button>
        <a href={backTo} className="ml-3 text-sm text-neutral-500 hover:text-neutral-700">
          Cancel
        </a>
      </form>
    </main>
  );
}
