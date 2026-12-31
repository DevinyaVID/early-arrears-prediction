# Early arrears review and handover

**Applied AI Deployment — Continuous Assessment**  
Devinya Vidanage · 268416D  
Advanced Deep Learning · MSc in Data Science and AI · University of Moratuwa

A collections officer has limited time to review instalments seven days past due. Which cases should come first? A logistic regression estimates the probability of an unpaid balance at day 30. TinyLlama chooses whether payment progress or previous delays should lead the internal handover. The application controls the wording and leaves every follow-up decision with the officer.

[Watch the recorded run](evidence/Arrears_Cloud_Demo.mp4) · [Evidence by criterion](evidence/README.md) · [One-page decision note](docs/Technical_Decision_Note.pdf) · [Architecture](docs/Architecture.pdf) · [Setup and execution](docs/Runbook.md) · [Sources and contributions](docs/Sources.md)

## Deployment and verification

The private Cloudflare Worker trained and evaluated a model on synthetic data. The R2 registry stored the passing artifact as pending. An attempt to deploy it before approval returned HTTP 409. A separate approval linked the training run to the exact model version. The release job ran automated tests, checked a priority case and a routine case, then activated the model and verified the active version. The recorded client then received HTTP 401 without credentials and successful predictions with private service authentication. Both recorded MLVOCA calls returned a valid response that put payment status first. The temporary model records were [removed](evidence/cloud/cleanup.json) after the recording.

The [training job](scripts/run-training.sh) and [deployment job](scripts/run-release.sh) are separate executable workflows. During the recorded project run, the shell jobs ran in the development workspace and called the cloud service. The repository also provides a [GitHub Actions deployment configuration](.github/workflows/release.yml) for the same release job. The evidence covers the executed shell workflow. No GitHub Actions run is claimed.

## Results on synthetic accounts

The model trained on 1,800 synthetic accounts. On 600 validation accounts, the pipeline selected the cutoff with the highest precision among those achieving at least 80% recall. The 35% cutoff determines which accounts receive priority. The registration decision uses recall and precision on a separate set of 600 test accounts.

| Test | Result | Interpretation |
|---|---:|---|
| Recall | 221 / 260 = 85.0% | 39 accounts that remained unpaid on day 30 were missed. The registration floor was 75%. |
| Precision | 221 / 325 = 68.0% | 104 flags were false alarms. The registration floor was 50%. |
| Flagging every account | 260 / 600 = 43.3% | A weak model that flags everyone fails the precision requirement. |
| Review volume | 325 / 600 = 54.2% | The remaining 275 accounts stay in the routine queue. |
| Priority case | 93.54% | Five previous delays and 15% paid. The score exceeds 35%. |
| Routine case | 1.53% | No previous delay and 92% paid. The score stays below 35%. |

All records were fabricated. No bank model, code, customer data or service is involved. Test performance describes the simulator only. A real collections team would need out-of-time validation, calibration, capacity checks, privacy review and independent release authority.

![The path from synthetic snapshots to a reviewed handover](docs/Architecture.png)

## Reproduce without cloud access

Use Node.js 24 and Bash for these four checks. On Windows, open Git Bash or WSL in a fresh copy of the project, in the folder containing this README. The checks use the included CSV files. Python 3.12 is needed for optional data regeneration and the cloud scripts.

```bash
bash scripts/build.sh
node scripts/validate-artifact.mjs
node scripts/local-evidence.mjs
node scripts/verify.mjs
```

The build runs 16 tests. The next command checks that the Worker loads. The third repeats the model registration experiment and regenerates three files in `evidence/local/`. The last compares the local model, source code and data with the saved cloud records and checks request IDs in the terminal recording. These checks run offline without cloud credentials.

## Files

| Path | Role |
|---|---|
| [Proposal](docs/Arrears_Proposal.docx) | One paragraph describing the use case, users, platform, data and a failure scenario. No submission date is asserted. |
| [Generator](ops/generate.py), [train](data/train.csv), [validation](data/validation.csv), [test](data/test.csv) | Independent synthetic snapshots generated with seed 268416. |
| [Training and evaluation](worker/ml.js) | A small regularised logistic regression with standardised features, threshold selection and conditional registration. |
| [Service](worker/service.js), [handover](worker/notes.js) | Registry, approval, activation, private inference and provider integration. |
| [Approval](ops/approve.py), [release](ops/release.py), [client](ops/client.py) | Separate entry points and protected transport. |
| [Demo](ops/demo.py), [client validation](ops/workshop.py), [renderer](ops/render.py) | Timed terminal capture, independent checks and conversion to MP4. |
| [Contract tests](tests/contract.test.mjs), [safety tests](tests/safety.test.mjs) | Acceptance, rejection, failure, privacy and consistency tests. |
| [Runbook](docs/Runbook.md) | Rebuild, cloud operation, rollback verification, cost controls and cleanup. |
