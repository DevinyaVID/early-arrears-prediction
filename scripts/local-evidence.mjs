import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const raw = readFileSync("dist/server/index.js", "utf8");
const { ASSETS, pipeline, gate, handover } = await import(
  "data:text/javascript;base64," +
    Buffer.from(raw + "\nexport {ASSETS,pipeline,gate,handover}").toString(
      "base64",
    )
);
mkdirSync("evidence/local", { recursive: true });
const save = (k, v) =>
  writeFileSync(
    "evidence/local/" + k + ".json",
    JSON.stringify(v, null, 2) + "\n",
  );
const results = [];
for (const mode of ["unaltered", "flip only training labels"]) {
  const data = { ...ASSETS.data };
  if (mode !== "unaltered") {
    const lines = data.train.trim().split("\n");
    data.train =
      [
        lines[0],
        ...lines.slice(1).map((s) => s.slice(0, -1) + (1 - Number(s.at(-1)))),
      ].join("\n") + "\n";
  }
  let calls = 0;
  const out = await pipeline(
    data,
    mode === "unaltered" ? ASSETS.digest : mode,
    ASSETS.revision,
    () => calls++,
  );
  assert.equal(
    out.state,
    mode === "unaltered" ? "PENDING_APPROVAL" : "REJECTED",
  );
  assert.equal(calls, mode === "unaltered" ? 1 : 0);
  results.push({
    source: "local holdout evaluation",
    mode,
    cutoff: out.artifact.model.cutoff,
    metrics: out.artifact.test,
    limits: out.artifact.limits,
    state: out.state,
    registration_calls: calls,
  });
  if (mode === "unaltered") save("candidate", out);
}
save("gate", results);
await handover(
  ASSETS.cases.priority,
  { priority: true },
  "normal",
  async (url, opt) => {
    const body = JSON.parse(opt.body);
    for (const k of [
      "nic",
      "account",
      "customer_name",
      "phone",
      "note",
      "email",
    ])
      assert(!opt.body.includes(ASSETS.cases.priority[k]));
    save("prompt", {
      source: "local test intercept of outbound request before network I/O",
      url,
      body,
    });
    return Response.json({
      done: true,
      model: body.model,
      response: '{"lead":"history"}',
    });
  },
);
