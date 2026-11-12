import { Link } from "react-router";

export function Sidebar() {
  return (
    <div className="space-y-4">
      <section className="rounded-lg bg-primary p-5 text-white shadow-sm">
        <h2 className="text-lg font-bold">Join the community</h2>
        <p className="mt-2 text-sm text-white/80">
          Share ideas, ask questions, and connect with your school community.
        </p>
        <Link
          to="/posts/new"
          className="mt-4 block rounded-md bg-surface px-4 py-2 text-center text-sm font-medium text-primary transition-colors hover:bg-muted"
        >
          Create a post
        </Link>
      </section>

      <section className="rounded-lg bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-bold text-ink">About rinf</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          A lightweight community platform for schools — forum, bulletin board, and confession
          wall.
        </p>
      </section>
    </div>
  );
}
