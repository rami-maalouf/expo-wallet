import { describe, expect, test } from "bun:test";
import { runTransfer } from "../lib/transfer-flow";

class TransferTimeoutError extends Error {
  name = "TransferTimeoutError";
}

describe("transfer flow", () => {
  test("a timeout is unconfirmed, not a failure, and posts nothing", async () => {
    let posts = 0;
    const outcome = await runTransfer({
      authorize: async () => { throw new TransferTimeoutError("Transfer authorization timed out"); },
      post: () => { posts += 1; },
    });
    expect(outcome).toEqual({ status: "unconfirmed" });
    expect(posts).toBe(0);
  });

  test("an authorization that never answers is cut off at the limit", async () => {
    let posts = 0;
    const outcome = await runTransfer({
      authorize: () => new Promise<void>(() => {}),
      post: () => { posts += 1; },
      limitMs: 20,
    });
    expect(outcome).toEqual({ status: "unconfirmed" });
    expect(posts).toBe(0);
  });

  test("a retry after a timeout posts exactly once", async () => {
    let posts = 0;
    let calls = 0;
    const steps = {
      authorize: async () => { if (++calls === 1) throw new TransferTimeoutError("x"); },
      post: () => { posts += 1; },
    };
    expect((await runTransfer(steps)).status).toBe("unconfirmed");
    expect((await runTransfer(steps)).status).toBe("completed");
    expect(posts).toBe(1);
  });

  test("other errors stay failures", async () => {
    const outcome = await runTransfer({ authorize: async () => { throw new Error("nope"); }, post: () => {} });
    expect(outcome.status).toBe("failed");
  });
});
