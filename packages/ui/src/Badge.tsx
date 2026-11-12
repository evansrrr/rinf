import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type BadgeProps = HTMLAttributes<HTMLSpanElement>;

/** Small pill that inverts with the theme (ink on surface). */
export function Badge({ className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded bg-ink px-1.5 py-0.5 text-xs font-medium text-surface",
        className
      )}
      {...props}
    />
  );
}
