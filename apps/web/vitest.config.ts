import { defineConfig } from "vitest/config";

/**
 * Plain Node environment.
 *
 * These tests cover two things that do not need a Workers runtime: the CSRF
 * guard's logic (pure), and structural invariants over the route modules (files
 * are read and inspected). Action-level integration tests would need
 * `@cloudflare/vitest-pool-workers`; the version published for this toolchain
 * ships an alpha Miniflare that fails to start, so that is deferred rather than
 * faked with a D1 stub that would only re-test the stub.
 */
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
