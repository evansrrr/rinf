import type { InputHTMLAttributes } from "react";
import { cn } from "./cn";

const baseClass =
  "w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-ink placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, ...props }: InputProps) {
  return <input className={cn(baseClass, className)} {...props} />;
}
