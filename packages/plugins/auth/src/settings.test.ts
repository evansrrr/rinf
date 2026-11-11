import { describe, expect, it } from "vitest";
import { MemorySettingsStore } from "@rinf/core";
import { AUTH_SETTING_KEYS, DEFAULT_AUTH_SETTINGS, getAuthSettings } from "./settings";

describe("auth settings", () => {
  it("returns defaults when nothing is stored", async () => {
    const settings = await getAuthSettings(new MemorySettingsStore());
    expect(settings).toEqual(DEFAULT_AUTH_SETTINGS);
    expect(settings.credential.password).toBe(true);
    expect(settings.connector.github).toBe(false);
    expect(settings.verification.rateLimit).toBe(true);
    expect(settings.deletion.purgeContent).toBe(false);
  });

  it("overrides a flag from the store", async () => {
    const store = new MemorySettingsStore();
    await store.set(AUTH_SETTING_KEYS.anonymousPosting, "false");
    await store.set(AUTH_SETTING_KEYS.connectorGoogle, "true");
    await store.set(AUTH_SETTING_KEYS.verificationRateLimit, "false");
    await store.set(AUTH_SETTING_KEYS.deletionPurgeContent, "true");

    const settings = await getAuthSettings(store);

    expect(settings.anonymousPosting).toBe(false);
    expect(settings.connector.google).toBe(true);
    expect(settings.credential.password).toBe(true);
    expect(settings.verification.rateLimit).toBe(false);
    expect(settings.deletion.purgeContent).toBe(true);
  });
});
