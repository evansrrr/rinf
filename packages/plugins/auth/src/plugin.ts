import type { Plugin } from "@rinf/core";
import { AUTH_PERMISSIONS } from "./permissions";
import { AUTH_SCHEMA } from "./schema";

export const authPlugin: Plugin = {
  id: "auth",
  name: "Authentication",
  version: "0.1.0",
  init(context) {
    context.registerSchema(AUTH_SCHEMA);
    for (const permission of Object.values(AUTH_PERMISSIONS)) {
      context.registerPermission(permission);
    }
  },
};
