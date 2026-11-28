import test from "node:test";
import assert from "node:assert/strict";
import {
  createQueryClient,
  clearQueryClientCache,
} from "../../src/lib/query-client.ts";

test("QueryClient: configuration defaults adhere to architectural specifications", () => {
  const client = createQueryClient();
  const defaultOptions = client.getDefaultOptions();

  // Stale time: 60 seconds
  assert.equal(defaultOptions.queries?.staleTime, 60 * 1000);

  // GC time: 5 minutes
  assert.equal(defaultOptions.queries?.gcTime, 5 * 60 * 1000);

  // Window focus refetch: disabled
  assert.equal(defaultOptions.queries?.refetchOnWindowFocus, false);

  // Reconnect refetch: enabled
  assert.equal(defaultOptions.queries?.refetchOnReconnect, true);

  // Mutations: do not auto-retry
  assert.equal(defaultOptions.mutations?.retry, false);
});

test("QueryClient: retry logic suppresses retries on auth or permission errors", () => {
  const client = createQueryClient();
  const retryFn = client.getDefaultOptions().queries?.retry;
  assert.equal(typeof retryFn, "function");

  // Generic network errors should retry below failureCount limit
  assert.equal(retryFn(0, new Error("Network timeout")), true);
  assert.equal(retryFn(1, new Error("Temporary socket error")), true);
  assert.equal(retryFn(2, new Error("Temporary socket error")), false); // Limit is 2

  // Auth / Permission errors must NEVER retry
  assert.equal(retryFn(0, new Error("401 Unauthorized")), false);
  assert.equal(retryFn(0, new Error("403 Forbidden")), false);
  assert.equal(retryFn(0, new Error("Permission denied for relation")), false);
  assert.equal(retryFn(0, new Error("JWT expired or invalid")), false);
  assert.equal(retryFn(0, new Error("violates row-level security policy")), false);
  assert.equal(retryFn(0, new Error("PGRST301 authorization failed")), false);
});

test("QueryClient: cache isolation on logout clears user data", () => {
  const client = createQueryClient();

  // Populate cache with mock private data
  client.setQueryData(["profiles", "current", "user_1"], {
    id: "user_1",
    full_name: "Original User",
  });
  client.setQueryData(["enrollments", "learner", "user_1"], [
    { id: "enr_1", course_id: "crs_1" },
  ]);

  assert.ok(client.getQueryData(["profiles", "current", "user_1"]));
  assert.ok(client.getQueryData(["enrollments", "learner", "user_1"]));

  // Trigger logout cache wipe
  clearQueryClientCache(client);

  // Cache must be completely empty
  assert.equal(client.getQueryData(["profiles", "current", "user_1"]), undefined);
  assert.equal(client.getQueryData(["enrollments", "learner", "user_1"]), undefined);
  assert.equal(client.getQueryCache().getAll().length, 0);
});
