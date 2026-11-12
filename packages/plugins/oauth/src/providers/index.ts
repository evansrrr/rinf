import type { OAuthProvider } from "../types";
import { githubProvider } from "./github";
import { googleProvider } from "./google";
import { oidcProvider } from "./oidc";

export const OAUTH_PROVIDERS: readonly OAuthProvider[] = [
  githubProvider,
  googleProvider,
  oidcProvider,
];

export { githubProvider } from "./github";
export { googleProvider } from "./google";
export { oidcProvider } from "./oidc";
