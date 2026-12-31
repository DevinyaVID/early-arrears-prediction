# Evidence by assessment criterion

**Run date** 31 December 2026. **Recorded model** `lr-300c5a436ff5c917`. The same full hash appears in training, approval, release, the active endpoint and every scored case. All timestamps in the API records are UTC. The [video](Arrears_Cloud_Demo.mp4) runs for 1 minute 56 seconds. Download it if the repository viewer does not play MP4 inline.

## Model deployment and inference

| Criterion | Where to look | What to check |
|---|---|---|
| Automated cloud pipeline | [Worker deployment](cloud/hosting.json), [pipeline report](cloud/pipeline.json), [implementation](../worker/ml.js) | One authenticated call fit 1,800 rows, selected a cut-off on 600 validation cases, evaluated 600 holdout cases and gated registration. |
| Gate and local failure | [Side-by-side outcomes](local/gate.json), [experiment](../scripts/local-evidence.mjs), [test log](local/tests.txt) | Reversing only the training labels caused every test case to be flagged. Recall alone would pass. At 43.3% precision the registration callback ran zero times. |
| Registry and approval | [Pending](cloud/pipeline.json), [blocked promotion](cloud/blocked_release.json), [empty endpoint](cloud/before_approval.json), [approval](cloud/approval.json) | Compare the execution, artifact and timestamps. The first promotion returned HTTP 409. A separate affirmative operator decision followed. |
| Independent CI/CD job | [Entry point](../scripts/run-release.sh), [job](../ops/release.py), [release receipt](cloud/release.json), [readback](cloud/active.json) | The shell job verified the existing approval and model hash, built and tested the service, then requested deployment. The service checked two cases before activation. The job verified the active version. The optional GitHub Actions workflow was never run. |
| Authentication and version | [401 response](cloud/no_auth.json), [live trace](cloud/trace.json), [priority](cloud/normal.json), [routine](cloud/routine.json) | At 00:12, the gateway returns HTTP 401 for the anonymous request. At 00:19, check the approved version and release job. At 00:36 and 00:55, compare the two scores with the release checks. The linked records contain the full hashes. |
| Rollback | [Runbook](../docs/Runbook.md#rollback-and-verification) and [decision note](../docs/Technical_Decision_Note.pdf) | At 01:49, see how to restore and test a previous approved package. The first deployment had no predecessor. No live rollback is claimed. |

## Foundation model

| Criterion | Evidence | Interpretation |
|---|---|---|
| Managed invocation | [Initial call](cloud/first_review.json), [recorded priority](cloud/normal.json), [recorded routine](cloud/routine.json) | The Worker called MLVOCA’s hosted TinyLlama API. The records include the provider status, time, accepted lead and verified text. Request IDs identify Worker requests. They are not provider-generated IDs. |
| Output validation | [Service checks](../worker/notes.js), [independent client](../ops/workshop.py) | The exact JSON field selects the first fact. The model cannot supply a queue action, phone number or arbitrary sentence. |
| Personal data | [Fabricated raw record](../data/cases/priority.json), [captured local request](local/prompt.json), [tests](../tests/safety.test.mjs) | Compare the hostile free text and identifiers in the raw fixture with the four fields sent to the model. The local intercept shows the outgoing body. The cloud receipts record the actual filtered facts. |
| Unsafe output | [Injected promise](cloud/promise.json), 01:13 | An extra field with a payment promise invalidated the entire response. The officer received no draft. |01:27
| Dependency failure | [Injected timeout](cloud/timeout.json),  and [scoring error](cloud/scoring_error.json), 01:41 | A timeout retained the verified score. A missing score suppressed both routing and the provider call. Both required manual review. |

## Reproducibility

- The [original timed terminal stream](cloud/demo.cast) was recorded during HTTPS calls. The MP4 renders those screens with their recorded timings and has no audio. Its captions are part of the terminal output. The operator entered the credential before recording began. The recording shows the anonymous request and subsequent authenticated requests.
- [Local verification](local/verification.txt) checks the five application request IDs, receipt chain, model digest, dataset and runtime code. [Local model](local/candidate.json) reproduces the stored artifact. HTTP times include network latency.
- [Cleanup](cloud/cleanup.json) lists all five model objects before removal and the empty prefix afterward. The model route was retired. All evidence here remains accessible offline.
- The [architecture](../docs/Architecture.pdf), [execution guide](../docs/Runbook.md) and [reuse disclosure](../docs/Sources.md) complete the supporting material.
