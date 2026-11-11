import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "@rinf/core";
import { createReport } from "./service";

class FakeStatement implements D1PreparedStatementLike {
  values: unknown[] = [];
  bind(...values: unknown[]): D1PreparedStatementLike {
    this.values = values;
    return this;
  }
  async all<T>(): Promise<D1Result<T>> {
    return { results: [] };
  }
  async first<T>(): Promise<T | null> {
    return null;
  }
  async run(): Promise<unknown> {
    return {};
  }
}

class FakeDb implements D1DatabaseLike {
  statement = new FakeStatement();
  prepare(_query: string): D1PreparedStatementLike {
    return this.statement;
  }
}

describe("createReport", () => {
  it("creates a pending report with a generated id", async () => {
    const db = new FakeDb();
    const report = await createReport(db, {
      targetType: "post",
      targetId: "post-1",
      reporterId: "user-1",
      reason: "Spam",
    });

    expect(report.id).toBeTruthy();
    expect(report.status).toBe("pending");
    expect(report.target_type).toBe("post");
    expect(report.target_id).toBe("post-1");
    expect(report.reason).toBe("Spam");
    expect(db.statement.values).toEqual([
      report.id,
      "post",
      "post-1",
      "user-1",
      "Spam",
      "pending",
      report.created_at,
    ]);
  });

  it("accepts an anonymous reporter", async () => {
    const db = new FakeDb();
    const report = await createReport(db, {
      targetType: "comment",
      targetId: "comment-1",
      reporterId: null,
      reason: "Harassment",
    });
    expect(report.reporter_id).toBeNull();
    expect(report.target_type).toBe("comment");
  });
});
