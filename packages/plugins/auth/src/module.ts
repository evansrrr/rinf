import type { RinfModule } from "@rinf/core";
import { AUTH_SCHEMA } from "./schema";

export const authModule: RinfModule = {
  id: "auth",
  name: "Authentication",
  version: "0.1.0",
  init(context) {
    context.registerSchema(AUTH_SCHEMA);
  },
};
