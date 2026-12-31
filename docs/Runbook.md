# Setup and execution

## Reproducible local checks

Use Node.js 24, Python 3.12 and Bash. There are no third-party ML or JavaScript dependencies. Work from the repository root. Use a separate checkout for any fresh run so that the submitted evidence remains unchanged.

```bash
python3 -m ops.generate
bash scripts/build.sh
node scripts/validate-artifact.mjs
node scripts/local-evidence.mjs
node scripts/verify.mjs
```

The generator uses a fixed seed and disjoint IDs. The cloud and local builds use the same three CSV files, case fixtures and Worker code. The Worker standardises the late count, average late days and share paid using training statistics. It fits the logistic coefficients with Newton iterations and an L2 penalty on the slopes. The 99 candidate cut-offs run from 0.01 to 0.99. Among validation points with recall at least 80%, the highest precision wins, followed by the higher threshold on a tie. Scores at or above the selected threshold flag a case. Test data does not determine that cut-off.

The [gate](../worker/ml.js) treats missing, nonfinite or out-of-range metrics as failure. Separate test floors require recall of at least 75% and precision of at least 50%. The recall floor follows a target of finding three out of four unpaid balances. The precision floor limits false alarms to at most one for each correct flag. These are design choices for synthetic triage. Each of the 600 test cases contributes once to the baseline metrics. The deliberate negative control reuses that test set solely to exercise failure handling.

## Private cloud execution

The live run used a Cloudflare Worker behind an owner-only ChatGPT Sites gateway. R2 held versioned model objects. The provider was MLVOCA’s noncommercial educational text API. The submitted archive preserves the recorded run and has storage detached. Repeating the hosted run requires an authorised private project, its service access and permission to use the provider. No AWS subscription is required.

1. Create a fresh **private** Worker project with the same hosting service. Assign its own project ID to `.openai/hosting.json`. Keep the site owner-only. The worker expects gateway authentication. Never expose the Worker directly on a public route. A public deployment would lose that boundary. For another host, implement an equivalent access check before all routes.
2. Set the project ID and origin below to the fresh deployment. This enables the R2 binding and emits a Worker ES module with embedded synthetic CSVs. Keep the model-specific JavaScript unchanged to reproduce the recorded version.

   ```bash
   export PROJECT_ID="your-new-private-project-id"
   export REVIEW_URL="https://your-project.your-namespace.chatgpt.site"
   node scripts/worker-mode.mjs "$PROJECT_ID"
   bash scripts/build.sh
   node scripts/validate-artifact.mjs
   ```

3. Publish the private Worker through the hosting service using that manifest and the built `dist/server/index.js`. Publish the Worker before initiating training. Set the owner-only service token at the hidden terminal prompt. The client restricts the host and disables redirects. Never commit a token or paste it into source, chat or a command argument. An anonymous POST to the review path must return 401.
4. Run `bash scripts/run-training.sh`. A single POST to `/api/train` fits the model, selects the threshold, tests the result and conditionally inserts a pending registry object. The model version uses the first 16 hex digits of the SHA-256 digest of the model, data and runtime digests, metrics and limits. The complete digest is always compared. A failed gate cannot write a model. Review the metrics, test log and data scope before continuing.
5. Run `python3 -m ops.approve`. Type the exact phrase the CLI requests, including the version. The approval object binds the selected digest and pipeline execution. Duplicate approval writes are refused. A repeated run of identical code and data reuses the original artifact. Use the original approval and matching pipeline receipt or a fresh project for a new demonstration.
6. Run `bash scripts/run-release.sh` as an independent job. It reads the pending and approval receipts, builds the Worker, runs the tests and requests deployment of the exact approved model. The Worker verifies the stored approval and probes the priority and routine cases before it moves the active pointer. The client reads the active trace and matches it to the release response. The job does not approve a model. Both roles share one private operator in this course environment. Production use would require separate identities, restricted permissions and independent approval.
7. Run `python3 -m ops.demo`. The terminal recorder calls the private endpoint and fails if the model, provider or safety results diverge. The provider is asked to select a leading fact. The only valid values are history and payment. The application renders the fixed sentences from the verified case. A provider timeout is limited to 35 seconds. Calls fail closed and are never silently replaced by a simulated success. The last three cases use explicit fault injection. The client allows 60 seconds per HTTP request. For an MP4, install FFmpeg with libass, DejaVu Sans Mono, Lato and Inter, then run `python3 -m ops.render`.
8. Inspect the saved responses and recording before cleanup. A new project generates different IDs and times. The submitted blocked-release and unauthenticated examples are historical records. To reproduce the blocked deployment, attempt the exact pending version before step 5 and confirm HTTP 409 and no active model. A fresh copy of the evidence must use its own receipts throughout.

## Optional GitHub Actions runner

The [workflow](../.github/workflows/release.yml) runs the same release entry point on manual dispatch from main. It expects fresh matching pipeline and approval receipts for the target project in the checked-out revision. Configure the private-demo environment with REVIEW_URL as a variable and REVIEW_SERVICE_TOKEN as a protected secret. Check the origin before use, restrict dispatch and review changes before exposing the secret to a job. Supply the exact approved version. The workflow has read-only repository permissions and uploads only the two release receipts. A private runner may consume minutes. This alternative was schema-checked only.

## Rollback and verification

1. Pause routing and let staff review cases manually. Locate the previous release in the version history and retrieve its original pipeline and approval records. Keep the model artifact, feature schema and saved cut-off together.
2. Use an isolated checkout with the previous receipts in `evidence/cloud/pipeline.json` and `evidence/cloud/approval.json`. Verify that their execution, full hash and approval agree. If runtime code has changed incompatibly, restore the matching private Worker version first while preserving its R2 binding.
3. Run the same release job. It checks approval, evaluates both probes, creates a new deployment record and activates the selected artifact. Call the authenticated status route and compare the returned configuration to that approved version.
4. Send both review cases. Check the version, score against the prior stored value within 0.000001, cut-off and queue result. Confirm valid handovers, safe timeout handling and rejection of an anonymous request. Compare error counts and response times with the previous successful deployment before resuming.
5. If the prior version is unavailable, any check fails or latency is materially worse, keep manual handling active. The demonstration was the first release and had no predecessor.

## Cleanup and cost control

The supplied cleanup is intentionally limited to one fresh experiment in a dedicated private project. Do not run it on a shared prefix. Capture the receipts first. Run `bash scripts/prepare-cleanup.sh` and publish that temporary Worker through the same private service with R2 still attached. It rejects ordinary inference. Run `python3 -m ops.cleanup`. The job checks the five recorded keys, version, digest and execution, refuses an unexpected inventory and confirms an empty prefix. After verifying the removal receipt, run `node scripts/archive-mode.mjs "$PROJECT_ID"` to disconnect R2. Publish only the static archive made by `bash scripts/archive.sh` or unpublish the private demo. No training or inference remains in the static build.

The actual evidence retains no service credentials. The local client checks application request IDs and measurements. They support audit of this prototype and are not independently signed attestations. This small deployment uses a single release operator and serial releases. It has no production concurrency control or monitoring SLA.
