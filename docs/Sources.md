# Sources, reuse and assistance

Ravindu Nirmal Fernando, *Continuous Assessment in Applied AI Deployment*, University of Moratuwa, November 2026, pp. 1–3. The assessment permits extensions of the workshop implementation and a cloud platform of the student's choice. The associated workshop illustrates the pipeline, model approval, authenticated inference and protected foundation-model calls. The recording is not redistributed.

| Material | Reuse and changes |
|---|---|
| [SageMaker workshop](https://github.com/rav94/sagemaker-ai-signal-to-action-workshop/blob/main/scripts/pipeline-definition.py) · [MIT notice](third-party/SageMaker-MIT.txt) | The fit, evaluate, gate, register and separately approve pattern informed the design. The submitted Worker implements these stages in JavaScript with an R2 registry. The workshop's AWS resources were not deployed. |
| [AI Signal Insight Action workshop](https://github.com/rav94/ai-signal-insight-action-workshop/blob/main/src/analyze/app.py) · [MIT notice](third-party/Bedrock-MIT.txt) | [Client checks](../ops/workshop.py) reuse the word-limit helper and adapt the enum helper. The application checks the exact handover against the case and rejects unexpected fields. Its hosted provider and request format differ from Bedrock. |
| [MLVOCA educational API](https://mlvoca.github.io/free-llm-api/) | Hosted TinyLlama via HTTPS. The prompt and schema request one lead field. This synthetic classroom use stays within the noncommercial scope. There is no commercial availability guarantee. |
| [Cloudflare Workers](https://developers.cloudflare.com/workers/) and [R2 Worker API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) | Serverless execution and object storage with conditional writes. Private access is provided by the deployment gateway. |
| [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) and [workflow schema](https://www.schemastore.org/github-workflow.json) | Optional release runner, checked against the schema. |
| [Asciicast v2](https://docs.asciinema.org/manual/asciicast/v2/) and [FFmpeg](https://ffmpeg.org/) | Timed terminal recording and MP4 rendering. |

## Code Reuse and Acknowledgements

This project builds upon the machine learning deployment patterns introduced during the Applied AI Deployment workshop conducted by Ravindu Nirmal Fernando.

The workshop's model evaluation, registration, and approval patterns informed the overall system architecture. Selected output validation functions were reused and adapted from the workshop implementation.

The project extends these concepts to an early arrears prediction and collections handover use case using logistic regression, Cloudflare Workers, R2, and TinyLlama.

The remaining implementation was independently developed, integrated, and tested by me, with assistance from ChatGPT for coding guidance, debugging, and technical problem-solving. I was responsible for executing the cloud deployment, managing the model approval process, preparing the technical documentation, and producing the demonstration recording.

All datasets and customer information used in this prototype are synthetic.