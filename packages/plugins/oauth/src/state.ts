import type { D1DatabaseLike } from "@rinf/core";
import { sha256 } from "@rinf/plugin-auth";

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export interface OAuthStateInfo {
  redirectTo: string;
}

/**
 * Creates a one-time CSRF state, storing only its hash so an attacker who
 * reads the database cannot replay it. Returns the raw state to embed in the
 * authorization URL.
 */
export async function createOAuthState(
  db: D1DatabaseLike,
  redirectTo: string,
  browserBinding: string
): Promise<string> {
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  // Bind the state to the browser that initiated the flow: a callback without
  // the matching cookie secret cannot consume it (prevents login CSRF).
  const stateHash = await sha256(`${state}\n${browserBinding}`);
  await db
    .prepare(
      "INSERT INTO oauth_states (id, state_hash, redirect_to, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(crypto.randomUUID(), stateHash, redirectTo, Date.now() + STATE_TTL_MS, Date.now())
    .run();
  return state;
}

/** Consumes (validates and deletes) a state, returning the stored redirect target. */
export async function consumeOAuthState(
  db: D1DatabaseLike,
  state: string,
  browserBinding: string
): Promise<OAuthStateInfo | null> {
  if (!state || !browserBinding) return null;
  const stateHash = await sha256(`${state}\n${browserBinding}`);
  const row = await db
    .prepare("SELECT * FROM oauth_states WHERE state_hash = ? AND expires_at > ?")
    .bind(stateHash, Date.now())
    .first<{ id: string; redirect_to: string | null }>();
  if (!row) return null;

  await db.prepare("DELETE FROM oauth_states WHERE id = ?").bind(row.id).run();
  return { redirectTo: row.redirect_to ?? "/" };
}
