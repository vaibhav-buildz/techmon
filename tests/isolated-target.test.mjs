import assert from "node:assert/strict";
import { test } from "node:test";
import { isolatedTarget } from "../scripts/isolated-target.mjs";

const ref = "abcdefghijklmnopqrst";

test("isolated verification requires an explicit confirmed project and matching API origin", () => {
  assert.throws(() => isolatedTarget({}), /reference/);
  assert.throws(() => isolatedTarget({ TECHMON_ISOLATED_PROJECT_REF: ref }), /Confirm/);
  const env = { TECHMON_ISOLATED_PROJECT_REF: ref, TECHMON_CONFIRM_ISOLATED_REF: ref };
  assert.deepEqual(isolatedTarget(env), { ref, origin: `https://${ref}.supabase.co` });
  assert.throws(() => isolatedTarget({ ...env, TECHMON_TEST_API_URL: "http://127.0.0.1:41421" }), /origin/);
});

test("TechMon production and FormSetu are rejected before any remote call", () => {
  for (const ref of ["utlmzmdzwrzjqizbwuwx", "kytxignbmzdznvpawaio"]) {
    assert.throws(() => isolatedTarget({ TECHMON_ISOLATED_PROJECT_REF: ref, TECHMON_CONFIRM_ISOLATED_REF: ref }), /excluded/);
  }
});
