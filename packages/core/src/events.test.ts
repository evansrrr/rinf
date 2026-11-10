import { describe, expect, it } from "vitest";
import { EventBus } from "./events";

describe("EventBus", () => {
  it("delivers events to subscribers", async () => {
    const bus = new EventBus();
    const received: string[] = [];

    bus.on<string>("post.created", (payload) => {
      received.push(payload);
    });

    await bus.emit("post.created", "hello");

    expect(received).toEqual(["hello"]);
  });

  it("unsubscribes via the returned function", async () => {
    const bus = new EventBus();
    const received: string[] = [];

    const off = bus.on<string>("post.created", (payload) => {
      received.push(payload);
    });
    off();

    await bus.emit("post.created", "hello");

    expect(received).toEqual([]);
  });
});
