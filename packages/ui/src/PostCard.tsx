export interface PostCardProps {
  title: string;
  excerpt: string;
  createdAt: number;
}

export function PostCard({ title, excerpt, createdAt }: PostCardProps) {
  return (
    <article className="rounded-xl border border-gray-200 p-4 transition-colors hover:border-blue-400">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="mt-1 line-clamp-2 text-sm text-gray-600">{excerpt}</p>
      <time className="mt-2 block text-xs text-gray-400">
        {new Date(createdAt).toLocaleString()}
      </time>
    </article>
  );
}
