"""Check the report, then bind one deliberate operator decision to one artifact."""

from ops.client import call, checked, credential, read, save


def approve(token, decision):
    p = checked(read("pipeline"))
    t = p["test"]
    if not (
        p["state"] == "PENDING_APPROVAL"
        and t["n"] == 600
        and t["recall"] >= 0.75
        and t["precision"] >= 0.5
        and decision == "APPROVE " + p["version"]
    ):
        raise SystemExit("Review required")
    body = {key: p[key] for key in ["version", "hash", "execution"]}
    receipt = call(token, "approve", {**body, "decision": decision})
    print(checked(receipt))
    save("approval", receipt)


if __name__ == "__main__":
    print(checked(read("pipeline")))
    decision = input("After reviewing, type APPROVE and the version: ")
    approve(credential(), decision)
