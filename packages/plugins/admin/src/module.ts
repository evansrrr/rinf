import type { RinfModule } from "@rinf/core";
import { ADMIN_SCHEMA } from "./schema";

export const adminModule: RinfModule = {
  id: "admin",
  name: "Administration",
  version: "0.1.0",
  init(context) {
    context.registerSchema(ADMIN_SCHEMA);
  },
};
