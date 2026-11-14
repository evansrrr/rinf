import type { D1DatabaseLike } from "./db";

/**
 * A module is a vertical slice of the application: its own tables, its own
 * routes, its own tests. Modules are packages that depend on `@rinf/core` in one
 * direction and are wired together at build time.
 *
 * This is a modular monolith, not a plugin system. There is no discovery, no
 * hot-loading and no public contract: adding a module means adding a package and
 * one line to the list in `plugins.server.ts`, and the same change may touch
 * core. The registry below exists only so that schema order stays explicit and a
 * duplicate id fails loudly instead of silently overwriting.
 *
 * The previous iteration also declared routes, UI slots, permissions and an event
 * bus here. Nothing ever read them — routes are files, permissions come from
 * `PERMISSION_CATALOG`, and cross-module work is a function call — so they were
 * removed rather than kept as an interface nobody implements.
 */
export interface ModuleContext {
  db: D1DatabaseLike;
  /** Queues DDL that `boot()` applies in registration order. */
  registerSchema(sql: string): void;
}

export interface RinfModule {
  id: string;
  name: string;
  version: string;
  init(context: ModuleContext): void | Promise<void>;
}

export class ModuleRegistry {
  private modules = new Map<string, RinfModule>();
  private schemas: string[] = [];

  constructor(private db: D1DatabaseLike) {}

  register(module: RinfModule): void {
    if (this.modules.has(module.id)) {
      throw new Error(`Module "${module.id}" is already registered`);
    }
    this.modules.set(module.id, module);
  }

  async init(): Promise<void> {
    const context: ModuleContext = {
      db: this.db,
      registerSchema: (sql) => this.schemas.push(sql),
    };

    for (const module of this.modules.values()) {
      await module.init(context);
    }
  }

  /** DDL in registration order, which is the order it has to be applied in. */
  getSchema(): string {
    return this.schemas.join("\n");
  }
}
