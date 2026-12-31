import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const read = (p) => readFileSync(p, "utf-8"),
  hash = (s) => createHash("sha256").update(s).digest("hex");
const data = Object.fromEntries(
  ["train", "validation", "test"].map((k) => [k, read("data/" + k + ".csv")]),
);
const cases = Object.fromEntries(
  ["priority", "routine"].map((k) => [
    k,
    JSON.parse(read("data/cases/" + k + ".json")),
  ]),
);
const src = ["ml", "notes", "service"]
  .map((k) => read("worker/" + k + ".js"))
  .join("\n");
const bundle = {
  data,
  cases,
  ui: read("worker/ui.html"),
  digest: hash(JSON.stringify(data)),
  revision: hash(src),
};
writeFileSync(
  "dist/server/index.js",
  "const ASSETS=" + JSON.stringify(bundle) + ";\n" + src,
);
