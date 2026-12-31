"""Private course service client. Use a terminal prompt. Tokens are never echoed or saved."""

import getpass
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

URL = os.environ.get(
    "REVIEW_URL", "https://early-arrears-review-d7.wryalpaca128.chatgpt.site"
).rstrip("/")
EVIDENCE = Path("evidence/cloud")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def credential():
    # Require the reviewed, owner-private hostname, even if the environment is changed.
    parsed = urllib.parse.urlsplit(URL)
    if not (
        parsed.scheme == "https"
        and re.fullmatch("[a-z0-9-]+[.][a-z0-9-]+[.]chatgpt[.]site", parsed.netloc)
        and not (parsed.path or parsed.query or parsed.fragment)
    ):
        raise ValueError("Use the exact HTTPS host of your own private deployment")
    print("Owner-only destination", URL, flush=True)
    return getpass.getpass("Service token (hidden): ")


def call(token, path, body=None):
    assert path in ("status", "train", "approve", "deploy", "review", "cleanup")
    headers = {
        "Accept": "application/json",
        "X-Review-Request": "v1",
        "Content-Type": "application/json",
    }
    if token:
        headers["OAI-Sites-Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        URL + "/api/" + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers=headers,
    )
    start = time.monotonic()
    try:
        response = urllib.request.build_opener(NoRedirect()).open(req, timeout=60)
    except urllib.error.HTTPError as e:
        response = e
    with response as r:
        record = {
            "url": req.full_url,
            "method": req.get_method(),
            "authenticated_request": bool(token),
            "status": r.status,
            "date": r.headers.get("Date"),
            "latency_ms": round((time.monotonic() - start) * 1000),
        }
        if r.headers.get_content_type() == "application/json":
            record["result"] = json.loads(r.read(100000))
        return record


def save(name, data):
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    (EVIDENCE / (name + ".json")).write_text(
        json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )


def read(name):
    return json.loads((EVIDENCE / (name + ".json")).read_text(encoding="utf-8"))


def checked(response):
    if response["status"] != 200 or "result" not in response:
        raise SystemExit(
            "Request refused or unavailable (HTTP "
            + str(response["status"])
            + "). No promotion."
        )
    return response["result"]
