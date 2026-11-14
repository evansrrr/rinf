import type { RinfModule } from "@rinf/core";
import { NOTIFICATIONS_SCHEMA } from "./schema";

/**
 * Notifications are triggered from the app's action layer (via helpers in
 * plugins.server.ts) rather than through an event bus, keeping this plugin a
 * thin data layer: schema + repository only.
 */
export const notificationsModule: RinfModule = {
  id: "notifications",
  name: "Notifications",
  version: "0.1.0",
  init(context) {
    context.registerSchema(NOTIFICATIONS_SCHEMA);
  },
};
