/**
 * Minimal className joiner. Drops falsy values so conditional classes stay
 * readable without an external dependency.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
