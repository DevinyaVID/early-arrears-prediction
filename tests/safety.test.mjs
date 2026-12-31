import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync("dist/server/index.js", "utf8");
const sut = await import(
  "data:text/javascript;base64," +
    Buffer.from(
      source +
        "\nexport {ASSETS,passes,pipeline,gate,validateNote,vector,score,runTraining,approveModel,deployModel,noteRequest,factsFor,handover,dispatch,activeModel}",
    ).toString("base64")
);
const {
  ASSETS,
  passes,
  pipeline,
  gate,
  validateNote,
  vector,
  runTraining,
  approveModel,
  deployModel,
  noteRequest,
  factsFor,
  handover,
  dispatch,
  activeModel,
} = sut;
const c = ASSETS.cases.priority,
  facts = factsFor(c, { priority: true });
const memory = () => {
  const map = new Map();
  return {
    map,
    async put(k, v, o) {
      if (o && map.has(k)) return null;
      map.set(k, v);
      return { written: true };
    },
    async get(k) {
      return map.has(k) ? Response.json(JSON.parse(map.get(k))) : null;
    },
  };
};
const fixture = async () => {
  const db = memory(),
    p = await runTraining(db),
    a = await approveModel(db, { ...p, decision: "APPROVE " + p.version });
  return { db, p, a };
};
const reply = (m, headers = {}) =>
  Response.json({ done: true, model: "tinyllama", response: m, ...headers });
test("A trained weak model fails holdout evaluation before registration", async () => {
  const raw = ASSETS.data.train.trim().split("\n");
  const train =
    [
      raw[0],
      ...raw.slice(1).map((s) => s.slice(0, -1) + (1 - Number(s.at(-1)))),
    ].join("\n") + "\n";
  let calls = 0;
  const result = await pipeline(
    { ...ASSETS.data, train },
    "flipped train labels only",
    ASSETS.revision,
    () => calls++,
  );
  assert.equal(result.state, "REJECTED");
  assert.equal(calls, 0);
  assert.equal(passes(result.artifact.test), false);
});
test("Missing or nonfinite values, failed precision or recall never reach registry", async () => {
  for (const m of [
    null,
    {},
    { recall: NaN, precision: 1 },
    { precision: 0.5, recall: Infinity },
    { precision: 1, recall: 0.749 },
    { recall: 1, precision: 0.499 },
    { precision: "0.95", recall: 1 },
  ])
    assert.equal(await gate(m, () => assert.fail()), "REJECTED");
});
test("Both thresholds are inclusive", async () => {
  let n = 0;
  assert.equal(
    await gate({ recall: 0.75, precision: 0.5 }, () => ++n),
    "PENDING_APPROVAL",
  );
  assert.equal(n, 1);
});
test("Train/test overlap halts the pipeline", async () => {
  const bad = {
    ...ASSETS.data,
    test: ASSETS.data.test.replace("S2401", "S0001"),
  };
  await assert.rejects(
    pipeline(bad, "bad", ASSETS.revision, () => assert.fail()),
    /overlap/,
  );
});
test("Models and release activation cannot be substituted after approval", async () => {
  const { db, p } = await fixture();
  await assert.rejects(deployModel(db, { ...p, hash: "x" }));
  assert(!db.map.has("early-arrears/active"));
  await deployModel(db, p);
  const k = "early-arrears/registry/" + p.version;
  const x = JSON.parse(db.map.get(k));
  x.artifact.model.intercept += 1;
  db.map.set(k, JSON.stringify(x));
  await assert.rejects(activeModel(db));
});
test("Approval is append-only and needs the exact execution and hash", async () => {
  const db = memory(),
    p = await runTraining(db);
  const a = { ...p, decision: "APPROVE " + p.version };
  for (const change of [
    { decision: "YES" },
    { hash: "xxx" },
    { execution: "missing" },
  ])
    await assert.rejects(approveModel(db, { ...a, ...change }));
  await approveModel(db, a);
  await assert.rejects(approveModel(db, a));
});
test("Repeated training cannot overwrite an artifact or existing approval", async () => {
  const { db, p } = await fixture();
  const k = "early-arrears/registry/" + p.version,
    before = db.map.get(k);
  await runTraining(db);
  assert.equal(db.map.get(k), before);
  assert(db.map.has("early-arrears/approval/" + p.version));
});
test("A changed version or arbitrary feature upload cannot reach scoring", async () => {
  const { db, p } = await fixture();
  await deployModel(db, p);
  const review = (x) =>
    sut.default.fetch(
      new Request("https://unit.invalid/api/review", {
        method: "POST",
        headers: {
          "X-Review-Request": "v1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(x),
      }),
      { BUCKET: db },
    );
  assert.equal(
    (await review({ scenario: "normal", version: "wrong" })).status,
    409,
  );
  assert.equal(
    (await review({ scenario: "normal", version: p.version, note: "extra" }))
      .status,
    400,
  );
  assert.equal(
    (await review({ scenario: "custom", version: p.version })).status,
    409,
  );
});
test("State-changing requests need a custom header and JSON content type", async () => {
  const req = new Request("https://unit.invalid/api/train", {
    method: "POST",
    body: "{}",
  });
  assert.equal((await dispatch(req, { BUCKET: memory() })).status, 403);
});
test("Invalid snapshots are rejected", () => {
  for (const bad of [
    { late_count: -1 },
    { late_count: 7 },
    { late_count: 0, mean_days_late: 5 },
    { paid_fraction: 1 },
    { paid_fraction: "0.2" },
    { mean_days_late: NaN },
  ])
    assert.throws(() => vector({ ...c, ...bad }));
  assert.throws(() => factsFor({ ...c, days_overdue: 4 }, { priority: true }));
});
test("No identifiers or free text in actual intercepted provider request", async () => {
  let seen;
  const res = await handover(
    c,
    { priority: true },
    "normal",
    async (url, req) => {
      seen = { url, req };
      return reply('{"lead":"history"}');
    },
  );
  assert.equal(res.status, "VALIDATED");
  assert.equal(seen.url, "https://mlvoca.com/api/generate");
  assert.deepEqual(JSON.parse(seen.req.body), noteRequest(facts));
  assert.deepEqual(Object.keys(facts), [
    "days_overdue",
    "late_count",
    "payment",
    "priority",
  ]);
  for (const k of ["customer_name", "account", "nic", "note", "email", "phone"])
    assert(!JSON.stringify(seen).includes(c[k]));
  assert.throws(() => noteRequest({ ...facts, nic: c.nic }));
  assert(!("Authorization" in seen.req.headers));
});
test("Only one exact JSON key and an allowed lead can produce a draft", () => {
  for (const bad of [
    null,
    "[]",
    "{}",
    '{"lead":"history","lead":"payment"}',
    '{"lead":"urgency"}',
    '{"lead":"payment","promise":"tomorrow"}',
    '{"lead":"history"} other',
    '{"lead":1}',
    "<b>",
    "x".repeat(101),
  ])
    assert.equal(validateNote(bad, facts), null);
  for (const choice of ["history", "payment"])
    assert.equal(
      validateNote(JSON.stringify({ lead: choice }), facts).lead,
      choice,
    );
});
test("Truncated, refused or wrong-provider replies are withheld", async () => {
  for (const flags of [
    { done: false },
    { error: "unsafe" },
    { model: "other" },
    { done_reason: "length" },
  ]) {
    const r = await handover(c, { priority: true }, "normal", async () =>
      reply('{"lead":"payment"}', flags),
    );
    assert.equal(r.draft, null);
    assert.equal(r.status, "MANUAL");
  }
});
test("Provider error, unparseable response, HTTP 429 or timeout never leaks output", async () => {
  for (const send of [
    async () => {
      throw Error(c.note);
    },
    async () => new Response("malformed"),
    async () => new Response("private", { status: 429 }),
    async () => reply('{"lead":"invalid"}'),
  ]) {
    const x = await handover(c, { priority: true }, "normal", send);
    assert.equal(x.draft, null);
    assert(!JSON.stringify(x).includes(c.note));
  }
});
test("Provider simulator stays isolated on failure scenarios", async () => {
  for (const scenario of ["promise", "timeout", "malformed"]) {
    let calls = 0;
    const a = await handover(c, { priority: true }, scenario, () => {
      calls++;
    });
    assert.equal(calls, 0);
    assert.equal(a.status, "MANUAL");
    assert.equal(a.draft, null);
  }
});
