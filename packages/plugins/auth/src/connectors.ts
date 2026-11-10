import type { AuthSettings } from "./types";

/**
 * An OAuth connector abstracts an external identity provider (GitHub, Google).
 * The auth plugin's login flow only knows about this interface — providers are
 * registered at build time and never change the login code path. The password
 * and email-code credential methods are native (handled in the service), while
 * GitHub/Google are connectors.
 */
export interface ConnectorIdentity {
  provider: "github" | "google";
  providerId: string;
  username: string;
  displayName?: string;
  email?: string;
  avatarUrl?: string;
}

export interface OAuthConnector {
  id: "github" | "google";
  displayName: string;
  enabled(settings: AuthSettings): boolean;
  authorizeUrl(state: string): string;
  exchangeCode(code: string): Promise<ConnectorIdentity>;
}

const connectors = new Map<string, OAuthConnector>();

export function registerConnector(connector: OAuthConnector): void {
  connectors.set(connector.id, connector);
}

export function listEnabledConnectors(settings: AuthSettings): OAuthConnector[] {
  return [...connectors.values()].filter((connector) => connector.enabled(settings));
}
