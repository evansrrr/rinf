import type { RinfModule } from "@rinf/core";
import { COMMENTS_SCHEMA } from "./schema";

export const commentsModule: RinfModule = {
  id: "comments",
  name: "Comments",
  version: "0.1.0",
  init(context) {
    context.registerSchema(COMMENTS_SCHEMA);
  },
};
