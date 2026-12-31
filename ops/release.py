"""A separate release workflow. No training or approval permission is exercised here."""

import subprocess

from ops.client import call, checked, credential, read, save


def release(token):
    p = checked(read("pipeline"))
    a = checked(read("approval"))
    body = {k: p[k] for k in ("version", "hash")}
    if (
        a["state"] != "APPROVED"
        or a["execution"] != p["execution"]
        or any(a[k] != v for k, v in body.items())
    ):
        raise SystemExit("Missing or inconsistent approval")
    subprocess.run(["bash", "scripts/build.sh"], check=True)
    subprocess.run(["node", "scripts/validate-artifact.mjs"], check=True)
    b = call(token, "deploy", body)
    result = checked(b)
    status = call(token, "status")
    active = checked(status)["active"]
    assert (
        active["release"] == result
        and active["approval"] == a
        and all(result[k] == v for k, v in body.items())
    )
    assert [v["priority"] for v in result["probes"]] == [True, False]
    save("release", b)
    save("active", status)
    print("Released and verified", result)


if __name__ == "__main__":
    release(credential())
