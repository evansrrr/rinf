export interface AvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
};

/**
 * First letter/digit of a display name, skipping leading symbols (e.g. `@`,
 * `_`, `-`). Falls back to `?` for an empty name.
 */
function getInitial(name: string): string {
  const match = name.trim().match(/[\p{L}\p{N}]/u);
  return (match ? match[0] : "?").toUpperCase();
}

export function Avatar({ name, src, size = "md", className = "" }: AvatarProps) {
  const initial = getInitial(name);

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`rounded-full border border-neutral-200 object-cover dark:border-neutral-700 ${sizeClasses[size]} ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-neutral-300 font-semibold text-neutral-500 dark:border-neutral-700 dark:text-neutral-400 ${sizeClasses[size]} ${className}`}
    >
      {initial}
    </span>
  );
}
