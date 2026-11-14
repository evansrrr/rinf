/** Rows per feed/search page. Kept in one place so paging stays consistent. */
export const PAGE_SIZE = 20;

/** Upper bound on `?page=`, so a crafted URL cannot ask for a huge offset. */
const MAX_PAGE = 2000;

/**
 * Parses `?page=` defensively: anything that is not a positive integer falls
 * back to page 1 rather than throwing or producing a negative offset.
 */
export function parsePageParam(raw: string | null): number {
  if (!raw) return 1;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return 1;
  return Math.min(value, MAX_PAGE);
}

/**
 * Fetches one row more than a page needs. The extra row answers "is there a next
 * page?" without a `COUNT(*)` over the whole table.
 */
export function splitPage<T>(rows: T[], size: number = PAGE_SIZE): { items: T[]; hasMore: boolean } {
  if (rows.length <= size) return { items: rows, hasMore: false };
  return { items: rows.slice(0, size), hasMore: true };
}
