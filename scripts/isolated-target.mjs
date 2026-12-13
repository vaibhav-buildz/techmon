import assert from "node:assert/strict";

// Keep the active production projects out of all rehearsal paths.
const excludedProjects = new Set(["utlmzmdzwrzjqizbwuwx", "kytxignbmzdznvpawaio"]);

export function isolatedTarget(env = process.env) {
  const ref = env.TECHMON_ISOLATED_PROJECT_REF;
  assert.match(ref ?? "", /^[a-z0-9]{20}$/, "Set the isolated project's 20-character reference");
  assert.ok(!excludedProjects.has(ref), "TechMon production and FormSetu are excluded");
  assert.equal(env.TECHMON_CONFIRM_ISOLATED_REF, ref, "Confirm the isolated project reference explicitly");
  const origin = `https://${ref}.supabase.co`;
  assert.ok(!env.TECHMON_TEST_API_URL || env.TECHMON_TEST_API_URL === origin, "API origin does not match the isolated project");
  return { ref, origin };
}
