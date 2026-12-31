// Run only after removing and verifying the demo objects.
import { readFileSync, writeFileSync } from "node:fs";
const path = ".openai/hosting.json";
const id = JSON.parse(readFileSync(path, "utf-8")).project_id;
const clean = JSON.parse(readFileSync("evidence/cloud/cleanup.json")).result;
if (
  !id ||
  process.argv[2] !== id ||
  clean.after.length !== 0 ||
  clean.before.length !== 5
)
  throw Error("Cleanup required");
writeFileSync(
  path,
  JSON.stringify(
    { project_id: id, r2: null, d1: null, static: { directory: "dist" } },
    null,
    2,
  ) + "\n",
);
