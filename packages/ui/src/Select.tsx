import type { SelectHTMLAttributes } from "react";
import { cn } from "./cn";

const baseClass =
  "rounded-md border border-border-strong bg-surface px-2 py-1.5 text-sm text-ink focus:border-primary focus:outline-none";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className, ...props }: SelectProps) {
  return <select className={cn(baseClass, className)} {...props} />;
}
