"""Remove the five recorded model objects only on the maintenance build."""

from ops.client import call, checked, credential, read, save


def cleanup(token):
    r = checked(read("release"))
    expected = {"job": r["job"], "hash": r["hash"]}
    before = call(token, "cleanup", {**expected, "action": "inspect"})
    data = checked(before)
    if (
        data["job"] != r["job"]
        or len(data["before"]) != 5
        or data["after"] != data["before"]
    ):
        raise SystemExit("Unexpected state. Check the project inventory.")
    log = call(token, "cleanup", {**expected, "action": "remove"})
    summary = checked(log)
    if (
        summary["job"] != r["job"]
        or summary["after"]
        or sorted(summary["before"]) != sorted(data["before"])
    ):
        raise SystemExit("Confirm the remaining objects before continuing.")
    save("cleanup", log)
    print(summary)


if __name__ == "__main__":
    cleanup(credential())
