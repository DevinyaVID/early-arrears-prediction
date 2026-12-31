"""Record real HTTPS demo calls to an asciicast v2 terminal stream and JSON receipts.
The recording starts AFTER the private credential prompt. Run from the project root.
"""

import json
import textwrap
import time
from datetime import UTC, datetime

from ops.client import EVIDENCE, URL, call, checked, credential, read, save
from ops.workshop import check_handover


def ensure(test):
    if not test:
        raise RuntimeError("Evidence did not verify. No completed recording.")


def run(token):
    released = checked(read("release"))
    version = released["version"]
    epoch = time.time()
    start = time.monotonic()
    output = (EVIDENCE / "demo.cast").open("w", encoding="utf-8")
    output.write(
        json.dumps(
            {
                "version": 2,
                "width": 85,
                "height": 24,
                "timestamp": int(epoch),
                "title": "Day 7 | Private service demonstration",
            }
        )
        + "\n"
    )

    def show(title, lines, caption="", hold=0):
        stamp = datetime.now(UTC).strftime("%H:%M:%S UTC")
        items = [
            (
                "36",
                "EARLY ARREARS  /  APPLIED AI DEPLOYMENT                      " + stamp,
            ),
            ("97", title),
            ("90", "─" * 81),
        ]
        for item in lines:
            style, line = item if isinstance(item, tuple) else ("37", item)
            items.extend(
                (style, v)
                for v in textwrap.wrap(line, 79, break_on_hyphens=False) or [""]
            )
        ensure(len(items) <= 18)
        items.extend([("37", "")] * (18 - len(items)))
        items.append(("90", "─" * 81))
        items.extend(("96", v) for v in textwrap.wrap(caption, 79))
        items.append(
            ("90", "SYNTHETIC INPUTS  /  PRIVATE HTTPS SERVICE  /  NO CUSTOMER CONTACT")
        )
        ensure(len(items) <= 23)
        screen = "\033[2J\033[H" + "\r\n".join(
            "  \033[" + s + "m" + v + "\033[0m" for s, v in items
        )
        elapsed = round(time.monotonic() - start, 3)
        output.write(json.dumps([elapsed, "o", screen], ensure_ascii=False) + "\n")
        output.flush()
        print(screen, flush=True)
        time.sleep(hold)

    def request(name, auth, path, payload=None):
        r = call(auth, path, payload)
        save(name, r)
        return r

    show(
        "01   Which overdue instalments need attention first?",
        [
            "A collections officer reviews an instalment seven days past due.",
            "The custom model estimates whether a balance will remain at day 30.",
            "",
            ("32", "LIVE    Cloudflare Worker  /  model registry in R2"),
            ("32", "LIVE    MLVOCA  /  TinyLlama text generation API"),
            "",
            ("33", "TEST    Inject a false promise and a provider timeout."),
            "",
            URL,
            "",
            "python -m ops.demo",
        ],
        "This terminal session records actual API calls. The credential was entered before recording started.",
        8,
    )
    show(
        "02   Check endpoint access",
        [
            "POST /api/review",
            "No service credential",
            "",
            ("33", "Waiting for an access decision ..."),
        ],
        "A protected inference route should refuse an unauthenticated request.",
    )
    body = {"version": version, "scenario": "normal"}
    anon = request("no_auth", None, "review", body)
    ensure(anon["status"] == 401)
    show(
        "02   Check endpoint access",
        [
            "POST /api/review      No service credential",
            (
                "33",
                "HTTP " + str(anon["status"]) + "    Request refused before scoring.",
            ),
            "",
            "GET  /api/status      Private service credential [hidden]",
            "Waiting for release metadata ...",
        ],
        "The client now authenticates and reads the active release from the private endpoint.",
    )
    status = request("trace", token, "status")
    state = checked(status)
    active = state["active"]
    a = active["approval"]
    c = active["candidate"]
    t = c["artifact"]["test"]
    ensure(
        active["release"] == released
        and c["version"] == a["version"] == version
        and c["hash"] == a["hash"] == released["hash"]
        and a["state"] == "APPROVED"
        and state["revision"] == released["runtime"]
    )
    ensure(a["execution"] == c["execution"] and c["initial"] == "PENDING_APPROVAL")
    show(
        "03   Trace the active release",
        [
            (
                "32",
                f"HTTP {anon['status']} without credentials     HTTP {status['status']} with private access",
            ),
            "",
            "Version          " + version,
            "Pipeline run     " + a["execution"],
            "Registry         " + c["initial"] + "  ->  " + a["state"],
            "Approved at      " + a["at"],
            "Release job      " + released["job"],
            "Activated at     " + released["at"],
            "",
            f"Holdout          {t['n']} synthetic accounts",
            f"Recall           {t['recall']:.0%}    minimum 75%",
            f"Precision        {t['precision']:.0%}    minimum 50%",
            f"Review cut-off   {c['artifact']['model']['cutoff']:.2f}    chosen on validation data",
        ],
        "The training job registered a passing version. A separate release job verified approval and both test cases before making it active.",
        11,
    )
    for i, (scenario, title) in enumerate(
        [
            ("normal", "Score a priority case"),
            ("routine", "Compare a routine case"),
            ("promise", "Block an invented promise"),
            ("timeout", "Handle a dependency timeout"),
            ("scoring_error", "Keep an unscored case visible"),
        ]
    ):
        head = f"{i + 4:02d}   {title}"
        live = i < 2
        startlines = [
            "POST /api/review     Service credential [hidden]",
            "Requested version    " + version,
            "Case                 " + scenario,
            "",
        ]
        if live:
            n = (
                "5 late in 6 months   /  15% paid"
                if i == 0
                else "0 late in 6 months   /  92% paid"
            )
            lines = [
                *startlines,
                "7 days overdue  /  " + n,
                "",
                ("32", "Running the deployed classifier and hosted model ..."),
            ]
            cap = "The Worker rebuilds the request from four facts. It excludes the synthetic name, NIC, contact details, account and free-text note."
        else:
            msg = [
                "Extra field asserts a promise to pay on Friday.",
                "The test adapter raises a timeout instead of calling the provider.",
                "The test adapter suppresses the prediction before note generation.",
            ][i - 2]
            lines = [
                *startlines,
                ("33", "CONTROLLED FAILURE INJECTION"),
                msg,
                "",
                "Waiting for a safe response ...",
            ]
            cap = "This controlled fault runs on the deployed endpoint. It does not represent an actual outage or an error from TinyLlama."
        show(head, lines, cap, 2)
        r = request(
            scenario, token, "review", {"version": version, "scenario": scenario}
        )
        v = checked(r)
        p = v["score"]
        f = v["note"]
        ensure(
            v["job"] == released["job"]
            and v["hash"] == released["hash"]
            and v["version"] == version
            and v["runtime"] == released["runtime"]
            and v["scenario"] == scenario
        )
        lines = [
            ("32", f"HTTP {r['status']}  /  {version}  /  {r['latency_ms']} ms"),
            "Request ID   " + v["request"],
            "",
        ]
        if p is not None:
            probe = released["probes"][1 if scenario == "routine" else 0]
            ensure(all(p[k] == probe[k] for k in ("score", "cutoff", "priority")))
            lines += [
                f"ML score     {p['score']:.2%}   /   cut-off {p['cutoff']:.0%}   /   "
                + ("PRIORITY" if p["priority"] else "ROUTINE")
            ]
        if live:
            text = check_handover(f, p, scenario)
            lines += [
                "",
                f"FM input     Day 7  /  {f['facts']['late_count']} late  /  partial payment  /  priority {p['priority']}",
                f"Provider     MLVOCA  /  {f['model']}  /  HTTP {f['http']}",
                "Provider UTC " + str(f["providerTime"]),
                "Accepted     " + json.dumps({"lead": f["lead"]}),
                "",
                ("32", "VALIDATED HANDOVER"),
                text,
            ]
            caption = "TinyLlama chooses which verified fact leads the note. The application supplies all wording and the officer decides on follow-up."
        else:
            key = ["INVALID_OUTPUT", "DEPENDENCY_UNAVAILABLE", "SCORE_UNAVAILABLE"][
                i - 2
            ]
            ensure(
                f["draft"] is None
                and f["status"] == "MANUAL"
                and f["reason"] == key
                and f["mode"] == ("skipped" if i == 4 else "injected")
            )
            ensure((p is None) == (i == 4))
            lines += [
                "",
                ("33", "FAULT INJECTION    " + scenario),
                "Trigger      " + msg,
                "Decision     " + f["status"],
                "Reason       " + f["reason"],
                "Handover     " + str(f["draft"]),
                "Model call   " + f["mode"],
                "",
                ("33", "No generated text reached the officer."),
            ]
            caption = [
                "Valid JSON can still be unsafe. The extra promise field invalidates the entire response. The officer keeps only verified facts.",
                "The dependency failed. Retain the score and route the case to manual review without claiming a successful handover.",
                "No score means no queue assignment and no model call. The officer reviews the case manually.",
            ][i - 2]
        show(head, lines, caption, 12 if live else 9)
    show(
        "09   How to roll back",
        [
            ("36", "Operational plan  /  no live rollback was attempted"),
            "",
            "1. Pause automatic routing and route cases to an officer.",
            "2. Re-run the release job for the last approved artifact and cut-off.",
            "3. Check the active version, full digest and approval against the registry.",
            "4. Repeat authenticated priority and routine cases.",
            "5. Compare scores, flags, latency and safe failure handling.",
            "",
            "No prior approval or a failed probe means manual review stays active.",
            "",
            (
                "32",
                "API receipts and local rejection test are linked in the evidence index.",
            ),
        ],
        "All account data is synthetic. The model supports queue ordering only.",
        9,
    )
    output.write(json.dumps([round(time.monotonic() - start, 3), "o", "\r"]) + "\n")
    output.close()
    print("Recorded", round(time.monotonic() - start, 1), "seconds")


if __name__ == "__main__":
    run(credential())
