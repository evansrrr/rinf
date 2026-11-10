import type { D1DatabaseLike } from "./db";

export interface SettingsStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export class MemorySettingsStore implements SettingsStore {
  private store = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
}

/**
 * A `SettingsStore` backed by the `settings` table in D1. Used by the app at
 * runtime so feature flags can be persisted and overridden by the operator.
 */
export class D1SettingsStore implements SettingsStore {
  constructor(private db: D1DatabaseLike) {}

  async get(key: string): Promise<string | null> {
    const row = await this.db
      .prepare("SELECT value FROM settings WHERE key = ?")
      .bind(key)
      .first<{ value: string }>();
    return row?.value ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .bind(key, value)
      .run();
  }
}
