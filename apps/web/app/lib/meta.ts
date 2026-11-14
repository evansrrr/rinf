import type { MetaFunction } from "react-router";

export const SITE_NAME = "rinf";
export const SITE_DESCRIPTION =
  "A lightweight community platform for schools — forum, bulletin board, and confession wall.";

/** Root default metadata, used when a route does not set its own title. */
export const rootMeta: MetaFunction = () => [
  { title: SITE_NAME },
  { name: "description", content: SITE_DESCRIPTION },
];

/**
 * Builds a route's metadata with a consistent `"<page> · rinf"` title. React
 * Router merges metadata from every matched route and the deepest `title` wins,
 * so a layout sets the section and a page overrides it.
 */
export function pageMeta(title: string, description?: string): MetaFunction {
  return () =>
    description
      ? [
          { title: `${title} · ${SITE_NAME}` },
          { name: "description", content: description },
        ]
      : [{ title: `${title} · ${SITE_NAME}` }];
}
