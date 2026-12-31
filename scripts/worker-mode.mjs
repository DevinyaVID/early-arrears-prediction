// Run only in a fresh, authorised private checkout to prepare the active Worker manifest.
import { readFileSync, writeFileSync } from "node:fs";
const path = ".openai/hosting.json";
const id = JSON.parse(readFileSync(path, "utf-8")).project_id;
if (!id || process.argv[2] !== id)
  throw Error("Supply this private project ID explicitly");
writeFileSync(
  path,
  JSON.stringify({ project_id: id, r2: "BUCKET", d1: null }, null, 2) + "\n",
);
