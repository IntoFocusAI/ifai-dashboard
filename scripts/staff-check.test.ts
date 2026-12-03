import assert from "node:assert/strict";
import test from "node:test";

import { createStaffCheck } from "../components/staff/staff-check.ts";

function harness(initialUser: string | null, staffUsers: string[]) {
  const state = { user: initialUser as string | null, fetches: 0, failFetch: false, failUser: false };
  const check = createStaffCheck({
    currentUserId: async () => {
      if (state.failUser) throw new Error("no session client");
      return state.user;
    },
    fetchStaff: async () => {
      state.fetches += 1;
      if (state.failFetch) throw new Error("network");
      return state.user !== null && staffUsers.includes(state.user);
    },
  });
  return { state, check };
}

test("the answer is cached for the same signed-in user", async () => {
  const { state, check } = harness("staff-1", ["staff-1"]);
  assert.equal(await check.isStaffViewer(), true);
  assert.equal(await check.isStaffViewer(), true);
  assert.equal(state.fetches, 1);
});

test("a different user gets a fresh answer, with no reset call (sign-out and sign-in without a reload)", async () => {
  const { state, check } = harness("staff-1", ["staff-1"]);
  assert.equal(await check.isStaffViewer(), true);
  state.user = null;
  assert.equal(await check.isStaffViewer(), false);
  state.user = "client-1";
  assert.equal(await check.isStaffViewer(), false);
  assert.equal(state.fetches, 3);
});

test("an auth state change re-fetches on the next call and tells subscribers", async () => {
  const { state, check } = harness("staff-1", ["staff-1"]);
  let told = 0;
  const unsubscribe = check.subscribeStaffViewer(() => {
    told += 1;
  });
  await check.isStaffViewer();
  check.resetStaffViewer();
  assert.equal(told, 1);
  await check.isStaffViewer();
  assert.equal(state.fetches, 2);
  unsubscribe();
  check.resetStaffViewer();
  assert.equal(told, 1);
});

test("any failure reads as not staff and a failure is not remembered", async () => {
  const { state, check } = harness("staff-1", ["staff-1"]);
  state.failFetch = true;
  assert.equal(await check.isStaffViewer(), false);
  state.failFetch = false;
  assert.equal(await check.isStaffViewer(), true, "the failure was not cached");
  state.failUser = true;
  assert.equal(await check.isStaffViewer(), true, "unknown user still asks the server");
  state.failUser = true;
  state.failFetch = true;
  assert.equal(await check.isStaffViewer(), false);
});
