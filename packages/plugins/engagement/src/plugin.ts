import type { Plugin } from "@rinf/core";
import { ENGAGEMENT_SCHEMA } from "./schema";

/**
 * Engagement (likes, bookmarks, subscriptions) owns its own schema and is
 * registered alongside `auth` only — every relation needs a signed-in user.
 */
export const engagementPlugin: Plugin = {
  id: "engagement",
  name: "Engagement",
  version: "0.1.0",
  init(context) {
    context.registerSchema(ENGAGEMENT_SCHEMA);
  },
};
