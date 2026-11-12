import { Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Avatar, PostCard } from "@rinf/ui";
import { markdownToPlainText } from "@rinf/plugin-markdown";
import { markdownSettings, postAuthors } from "../plugins.server";

export async function loader({ context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const posts = await new PostRepository(db).list();
  const authors = await postAuthors(db, posts);
  const markdown = await markdownSettings(db);
  return { posts, authors: Object.fromEntries(authors), markdownEnabled: markdown.enabled };
}

export default function Index() {
  const { posts, authors, markdownEnabled } = useLoaderData<typeof loader>();

  return (
    <section>
      <Link
        to="/posts/new"
        className="mb-5 flex items-center gap-3 rounded-lg border border-neutral-300 bg-white p-3 transition-colors hover:border-primary dark:border-neutral-700 dark:bg-neutral-900"
      >
        <Avatar name="Anonymous" size="sm" />
        <span className="text-neutral-500 dark:text-neutral-400">What's on your mind?</span>
      </Link>

      {posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-300 p-12 text-center dark:border-neutral-700">
          <p className="text-lg font-semibold text-neutral-700 dark:text-neutral-300">No posts yet</p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Be the first to share something with your community.
          </p>
          <Link
            to="/posts/new"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
          >
            Write the first post
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 rounded-lg bg-white shadow-sm dark:divide-neutral-800 dark:bg-neutral-900">
          {posts.map((post) => {
            const author = post.author_id ? authors[post.author_id] : undefined;
            return (
              <Link key={post.id} to={`/posts/${post.id}`} className="group block">
                <PostCard
                  title={post.title}
                  excerpt={markdownEnabled ? markdownToPlainText(post.content) : post.content}
                  createdAt={post.created_at}
                  author={
                    author ? { name: author.displayName, avatarUrl: author.avatarUrl } : undefined
                  }
                />
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
