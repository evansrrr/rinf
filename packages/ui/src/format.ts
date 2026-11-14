/**
 * Relative timestamps for cards and notifications.
 *
 * Formatting goes through `Intl.RelativeTimeFormat`, so "5m ago" / "5 分钟前"
 * come from the platform rather than a hand-written table. `locale` is a BCP-47
 * tag; callers pass the active UI locale.
 */
export function timeAgo(timestamp: number, locale = "en"): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "narrow" });

  if (seconds < 60) return relative.format(0, "second");

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return relative.format(-minutes, "minute");

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return relative.format(-hours, "hour");

  const days = Math.floor(hours / 24);
  if (days < 30) return relative.format(-days, "day");

  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp);
}

/** Estimated reading time in minutes (≈200 words per minute, minimum 1). */
export function readTimeMinutes(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
