import type { D1DatabaseLike } from "./db";
import type { EventBus } from "./events";
import type { Permission } from "./permissions";
import type { SettingsStore } from "./settings";

export interface Route {
  method: string;
  path: string;
  handler: (request: Request) => Promise<Response> | Response;
}

export interface Slot {
  id: string;
}

export interface PluginContext {
  db: D1DatabaseLike;
  hooks: EventBus;
  settings: SettingsStore;
  registerRoute(route: Route): void;
  registerPermission(permission: Permission): void;
  registerSchema(sql: string): void;
  registerSlot(slot: Slot): void;
}

export interface Plugin {
  id: string;
  name: string;
  version: string;
  init(context: PluginContext): void | Promise<void>;
}

export interface PluginRegistryOptions {
  db: D1DatabaseLike;
  hooks: EventBus;
  settings: SettingsStore;
}

/**
 * A compile-time plugin registry. Plugins are wired into the app at build
 * time (no runtime hot-loading) and receive a context that lets them register
 * routes, permissions, schema migrations, and UI slots.
 */
export class PluginRegistry {
  private plugins = new Map<string, Plugin>();
  private routes: Route[] = [];
  private permissions: Permission[] = [];
  private schemas: string[] = [];
  private slots: Slot[] = [];

  constructor(private options: PluginRegistryOptions) {}

  register(plugin: Plugin): void {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin "${plugin.id}" is already registered`);
    }
    this.plugins.set(plugin.id, plugin);
  }

  async init(): Promise<void> {
    const context: PluginContext = {
      db: this.options.db,
      hooks: this.options.hooks,
      settings: this.options.settings,
      registerRoute: (route) => this.routes.push(route),
      registerPermission: (permission) => this.permissions.push(permission),
      registerSchema: (sql) => this.schemas.push(sql),
      registerSlot: (slot) => this.slots.push(slot),
    };

    for (const plugin of this.plugins.values()) {
      await plugin.init(context);
    }
  }

  listRoutes(): readonly Route[] {
    return this.routes;
  }

  listPermissions(): readonly Permission[] {
    return this.permissions;
  }

  listSlots(): readonly Slot[] {
    return this.slots;
  }

  getSchema(): string {
    return this.schemas.join("\n");
  }
}
