import type { RinfModule } from "@rinf/core";
import { ANALYTICS_SCHEMA } from "./schema";

/**
 * Analytics is an optional, settings-gated module that owns only its rollup
 * table. It has no dependency on `auth`: page views can be counted on
 * deployments where accounts are disabled, though the admin toggle requires
 * a super admin.
 */
export const analyticsModule: RinfModule = {
  id: "analytics",
  name: "Analytics",
  version: "0.1.0",
  init(context) {
    context.registerSchema(ANALYTICS_SCHEMA);
  },
};
