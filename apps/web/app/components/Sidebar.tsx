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
          className="mt-4 block rounded-md bg-white px-4 py-2 text-center text-sm font-medium text-primary transition-colors hover:bg-neutral-100"
        >
          Create a post
        </Link>
      </section>

      <section className="rounded-lg bg-white p-5 shadow-sm dark:bg-neutral-900">
        <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">About rinf</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
          A lightweight community platform for schools — forum, bulletin board, and confession
          wall.
        </p>
      </section>
    </div>
  );
}
