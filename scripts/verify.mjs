import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const file = (p) => readFileSync(p, "utf-8");
const json = (p) => JSON.parse(file(p + ".json"));
const receipt = (k) => json("evidence/cloud/" + k);
const check = (k) => {
  const r = receipt(k);
  assert.equal(r.status, 200);
  assert.equal(r.authenticated_request, true);
  return r.result;
};
const pipeline = check("pipeline"),
  a = check("approval"),
  r = check("release"),
  trace = check("trace"),
  local = json("evidence/local/candidate");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const candidate = trace.active.candidate;
assert.equal(hash(JSON.stringify(candidate.artifact)), pipeline.hash);
assert.equal("lr-" + pipeline.hash.slice(0, 16), a.version);
assert.equal(
  pipeline.revision,
  hash(
    ["ml", "notes", "service"]
      .map((k) => file("worker/" + k + ".js"))
      .join("\n"),
  ),
);
assert.equal(
  pipeline.source,
  hash(
    JSON.stringify(
      Object.fromEntries(
        ["train", "validation", "test"].map((k) => [
          k,
          file("data/" + k + ".csv"),
        ]),
      ),
    ),
  ),
);
assert.equal(pipeline.revision, r.runtime);
assert.deepEqual(trace.active, check("active").active);
assert.deepEqual(r, trace.active.release);
assert.deepEqual(a, trace.active.approval);
assert.deepEqual(candidate.artifact, local.artifact);
assert.equal(candidate.execution, pipeline.execution);
assert.equal(a.execution, pipeline.execution);
assert.equal(pipeline.state, "PENDING_APPROVAL");
assert.equal(a.state, "APPROVED");
assert.equal(receipt("blocked_release").status, 409);
assert.equal(check("before_approval").active, null);
assert(
  Date.parse(pipeline.finished) < Date.parse(a.at) &&
    Date.parse(a.at) < Date.parse(r.at),
);
assert.equal(receipt("no_auth").status, 401);
assert.equal(receipt("no_auth").authenticated_request, false);
const recording = file("evidence/cloud/demo.cast");
for (const item of [candidate, local, pipeline, a, r]) {
  assert.equal(item.version, r.version);
  assert.equal(item.hash, r.hash);
}
console.log(
  "Source, split digest, local training and cloud version match",
  r.version,
);
console.log(
  "Blocked deployment, explicit approval, release ID and unauthenticated 401 checked.",
);
for (const [i, k] of [
  "normal",
  "routine",
  "promise",
  "timeout",
  "scoring_error",
].entries()) {
  const x = check(k);
  assert.equal(x.runtime, r.runtime);
  assert.equal(x.scenario, k);
  assert.equal(x.hash, r.hash);
  assert.equal(x.version, r.version);
  assert.equal(x.job, r.job);
  assert(recording.includes(x.request));
  if (i < 2) {
    assert.equal(x.note.http, 200);
    assert.equal(x.note.status, "VALIDATED");
    assert.equal(x.note.mode, "live");
    assert.equal(x.score.score, r.probes[i].score);
    assert.equal(x.score.priority, i === 0);
    assert(x.note.providerTime);
    assert.equal(x.note.model, "tinyllama");
    assert(["history", "payment"].includes(x.note.lead));
    assert(!/friday|promise|FAKE|Customer|TEST-NIC|@/i.test(x.note.draft));
  } else {
    assert.equal(x.note.draft, null);
    assert.equal(x.note.status, "MANUAL");
    assert.equal(
      x.note.reason,
      ["INVALID_OUTPUT", "DEPENDENCY_UNAVAILABLE", "SCORE_UNAVAILABLE"][i - 2],
    );
    if (i === 4) {
      assert.equal(x.score, null);
      assert.equal(x.note.mode, "skipped");
    }
  }
  console.log(k, x.request, x.note.status);
}
const [good, bad] = json("evidence/local/gate");
assert.equal(good.registration_calls, 1);
assert.equal(bad.registration_calls, 0);
assert.equal(bad.state, "REJECTED");
assert(bad.metrics.precision < bad.limits.precision);
const cleanup = check("cleanup");
assert.equal(cleanup.job, r.job);
assert.equal(cleanup.before.length, 5);
assert.deepEqual(cleanup.after, []);
const duration = JSON.parse(recording.trim().split("\n").at(-1))[0];
assert(duration > 0 && duration <= 300);
console.log(
  "Rejection, cleanup and terminal recording checked. Duration in seconds",
  duration,
);
