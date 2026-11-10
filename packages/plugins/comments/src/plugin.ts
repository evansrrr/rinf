import type { Plugin } from "@rinf/core";
import { COMMENT_PERMISSIONS } from "./permissions";
import { COMMENTS_SCHEMA } from "./schema";

export const commentsPlugin: Plugin = {
  id: "comments",
  name: "Comments",
  version: "0.1.0",
  init(context) {
    context.registerSchema(COMMENTS_SCHEMA);
    for (const permission of Object.values(COMMENT_PERMISSIONS)) {
      context.registerPermission(permission);
    }
  },
};
