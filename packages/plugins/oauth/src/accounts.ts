import type { D1DatabaseLike } from "@rinf/core";

export interface OAuthAccountRow {
  id: string;
  user_id: string;
  provider: string;
  provider_id: string;
  created_at: number;
}

export class OAuthAccountRepository {
  constructor(private db: D1DatabaseLike) {}

  async findByProvider(provider: string, providerId: string): Promise<OAuthAccountRow | null> {
    return this.db
      .prepare("SELECT * FROM oauth_accounts WHERE provider = ? AND provider_id = ?")
      .bind(provider, providerId)
      .first<OAuthAccountRow>();
  }

  async link(userId: string, provider: string, providerId: string): Promise<void> {
    await this.db
      .prepare(
        "INSERT OR IGNORE INTO oauth_accounts (id, user_id, provider, provider_id, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .bind(crypto.randomUUID(), userId, provider, providerId, Date.now())
      .run();
  }

  async deleteByUserId(userId: string): Promise<void> {
    await this.db.prepare("DELETE FROM oauth_accounts WHERE user_id = ?").bind(userId).run();
  }
}
