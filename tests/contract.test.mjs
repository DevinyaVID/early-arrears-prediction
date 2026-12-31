import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/server/index.js";
export function bucket() {
  const store = new Map();
  return {
    store,
    async get(k) {
      return store.has(k) ? Response.json(JSON.parse(store.get(k))) : null;
    },
    async put(k, v, opt) {
      if (opt && store.has(k)) return null;
      store.set(k, v);
      return { ok: true };
    },
  };
}
export async function post(BUCKET, path, body = {}) {
  const request = new Request("https://unit.invalid/api/" + path, {
    method: "POST",
    headers: { "X-Review-Request": "v1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const res = await worker.fetch(request, { BUCKET });
  return [res.status, await res.json()];
}
test("gate, manual approval, independent release and safety injection", async () => {
  const db = bucket(),
    [s, p] = await post(db, "train");
  assert.equal(s, 200);
  assert.equal(p.state, "PENDING_APPROVAL");
  const { version, hash, execution } = p;
  assert.equal((await post(db, "deploy", { version, hash }))[0], 409);
  assert.equal(
    (
      await post(db, "approve", {
        version,
        hash,
        execution,
        decision: "APPROVE " + version,
      })
    )[0],
    200,
  );
  assert.equal((await post(db, "deploy", { version, hash }))[0], 200);
  const [code, v] = await post(db, "review", { version, scenario: "promise" });
  assert.equal(code, 200);
  assert.equal(v.note.status, "MANUAL");
  assert.equal(v.note.draft, null);
  console.log(p.test, p.cutoff, p.version);
});
