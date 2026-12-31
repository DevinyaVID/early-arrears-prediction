"""Request fit, validation, holdout and gated remote registration. No approval."""

from ops.client import call, checked, credential, save


def train(token):
    log = call(token, "train", {})
    p = checked(log)
    assert (
        p["state"] == "PENDING_APPROVAL"
        and p["test"]["recall"] >= 0.75
        and p["test"]["precision"] >= 0.5
    )
    save("pipeline", log)
    print("Pending review", p, flush=True)


if __name__ == "__main__":
    train(credential())
