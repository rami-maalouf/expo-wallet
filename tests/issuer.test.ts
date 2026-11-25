import { describe, expect, test } from "bun:test";
import { createIssuer } from "../lib/card-service";

function memoryStore() {
  const records = new Map<string, string>();
  return {
    getItemSync: (key: string) => records.get(key) ?? null,
    setItemSync: (key: string, value: string) => { records.set(key, value); },
    removeItemSync: (key: string) => { records.delete(key); },
  };
}

describe("simulated card issuer", () => {
  test("rejects the first freeze while purchases remain enabled, even after a restart", () => {
    const store = memoryStore();
    const issuer = createIssuer(store);
    expect(issuer.read()).toBe(false);
    expect(issuer.change(true)).toEqual({ confirmed: false, frozen: false });
    const reopened = createIssuer(store);
    expect(reopened.read()).toBe(false);
    expect(reopened.change(true)).toEqual({ confirmed: true, frozen: true });
    expect(createIssuer(store).read()).toBe(true);
  });

  test("repeating a confirmed request is safe, including after unfreezing", () => {
    const issuer = createIssuer(memoryStore());
    expect(issuer.change(false).frozen).toBe(false);
    expect(issuer.change(true).confirmed).toBe(false);
    expect(issuer.change(true).confirmed).toBe(true);
    expect(issuer.change(true)).toEqual({ confirmed: true, frozen: true });
    expect(issuer.change(false)).toEqual({ confirmed: true, frozen: false });
    expect(issuer.change(true)).toEqual({ confirmed: true, frozen: true });
  });

  test("a reset starts a fresh take with the first rejection rearmed", () => {
    const issuer = createIssuer(memoryStore());
    issuer.change(true);
    issuer.change(true);
    issuer.reset();
    expect(issuer.read()).toBe(false);
    expect(issuer.change(true)).toEqual({ confirmed: false, frozen: false });
  });

  test("a failed durable write never acknowledges a status change", () => {
    const store = memoryStore();
    createIssuer(store).change(true);
    const failing = createIssuer({
      ...store,
      setItemSync: () => { throw new Error("storage unavailable"); },
    });
    expect(() => failing.change(true)).toThrow("storage unavailable");
    expect(createIssuer(store).read()).toBe(false);
  });
});
