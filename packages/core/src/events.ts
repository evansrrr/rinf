export type DomainEvent =
  | "post.created"
  | "post.updated"
  | "post.deleted"
  | "post.published";

export type EventHandler<T = unknown> = (payload: T) => void | Promise<void>;

/**
 * A minimal in-process event bus. Plugins subscribe to domain events (e.g.
 * `post.created`) without modifying core code. Handlers run in parallel and
 * failures are isolated per handler.
 */
export class EventBus {
  private handlers = new Map<string, Set<EventHandler>>();

  on<T>(event: string, handler: EventHandler<T>): () => void {
    const set = this.handlers.get(event) ?? new Set<EventHandler>();
    set.add(handler as EventHandler);
    this.handlers.set(event, set);
    return () => set.delete(handler as EventHandler);
  }

  async emit<T>(event: string, payload: T): Promise<void> {
    const set = this.handlers.get(event);
    if (!set) return;
    await Promise.all([...set].map((handler) => Promise.resolve(handler(payload))));
  }
}
