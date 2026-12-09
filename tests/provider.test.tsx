import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { useIssuer as IssuerHook } from "../lib/issuer";

const reportError = mock(() => {});
const logEvent = mock((_name: string) => {});
mock.module("expo-observe", () => ({ Observe: { reportError, logEvent } }));

const records = new Map<string, string>();
let unavailable = false;
mock.module("expo-sqlite/kv-store", () => ({
  default: {
    getItemSync(key: string) {
      if (unavailable) throw new Error("unavailable");
      return records.get(key) ?? null;
    },
    setItemSync(key: string, value: string) {
      if (unavailable) throw new Error("unavailable");
      records.set(key, value);
    },
    removeItemSync(key: string) { records.delete(key); },
  },
}));

const { IssuerProvider, useIssuer } = await import("../lib/issuer");
let state: ReturnType<typeof IssuerHook>;
let tree: ReactTestRenderer;

function Observer() {
  state = useIssuer();
  return null;
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  records.clear();
  reportError.mockClear();
  logEvent.mockClear();
  unavailable = false;
  await act(async () => { tree = create(<IssuerProvider><Observer /></IssuerProvider>); });
});

afterEach(async () => { await act(async () => tree.unmount()); });

test("a failed write and reload keeps the recovery action available after leaving the screen", async () => {
  unavailable = true;
  await act(() => state.change(true));
  await act(() => state.clearError());
  expect(state.ready).toBe(false);
  expect(state.error).toBe("We couldn’t load your card status.");
  unavailable = false;
  await act(() => state.reload());
  expect(state.ready).toBe(true);
  expect(state.frozen).toBe(false);
  expect(state.error).toBeNull();
});

test("reset cancels a pending freeze and rearms the rejected request", async () => {
  await act(async () => {
    const pending = state.change(true);
    await state.resetRehearsal();
    await pending;
  });
  expect(state.pending).toBe(false);
  expect(state.frozen).toBe(false);
  await act(() => state.change(true));
  expect(state.frozen).toBe(false);
  expect(state.error).toContain("still enabled");
  expect(reportError).not.toHaveBeenCalled();
  expect(logEvent).toHaveBeenCalledWith("card.freeze_rejected");
});

test("a rejected freeze is not reported as an error and the retry succeeds", async () => {
  await act(() => state.change(true));
  expect(state.frozen).toBe(false);
  expect(state.error).toContain("still enabled");
  expect(reportError).not.toHaveBeenCalled();
  await act(() => state.change(true));
  expect(state.frozen).toBe(true);
  expect(state.error).toBeNull();
  expect(reportError).not.toHaveBeenCalled();
});
