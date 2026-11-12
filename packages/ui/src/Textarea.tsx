import type { TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

const baseClass =
  "w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 leading-relaxed text-ink placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({ className, ...props }: TextareaProps) {
  return <textarea className={cn(baseClass, className)} {...props} />;
}
