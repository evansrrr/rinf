import type { Plugin } from "@rinf/core";
import { PERMISSION_LIST } from "./permissions";
import { ADMIN_SCHEMA } from "./schema";

export const adminPlugin: Plugin = {
  id: "admin",
  name: "Administration",
  version: "0.1.0",
  init(context) {
    context.registerSchema(ADMIN_SCHEMA);
    for (const permission of PERMISSION_LIST) {
      context.registerPermission({ id: permission.id, description: permission.description });
    }
  },
};
