import { Link } from "react-router";

export function Sidebar() {
  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-neutral-200 p-4">
        <h2 className="text-lg font-bold text-neutral-900">About rinf</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          A lightweight community platform for schools — forum, bulletin board, and confession
          wall.
        </p>
      </section>

      <section className="rounded-lg border border-neutral-200 p-4">
        <h2 className="text-lg font-bold text-neutral-900">Start writing</h2>
        <p className="mt-2 text-sm text-neutral-600">
          Share something with your school community.
        </p>
        <Link
          to="/posts/new"
          className="mt-3 block rounded-md border border-primary px-4 py-2 text-center text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white"
        >
          Create a post
        </Link>
      </section>
    </div>
  );
}
