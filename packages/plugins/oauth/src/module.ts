import type { RinfModule } from "@rinf/core";
import { OAUTH_SCHEMA } from "./schema";

/**
 * The OAuth / SSO plugin registers the tables for external-account links and
 * in-flight CSRF state. Providers (GitHub, Google, OIDC) are configured by the
 * deployer via Worker environment variables and enabled per-provider through
 * `oauth.*.enabled` settings (all off by default).
 */
export const oauthModule: RinfModule = {
  id: "oauth",
  name: "OAuth / SSO",
  version: "0.1.0",
  init(context) {
    context.registerSchema(OAUTH_SCHEMA);
  },
};
