"""Optional GitHub Actions runner for the same release workflow used in the demonstration."""

import os
import re
import urllib.parse

from ops.client import URL, checked, read
from ops.release import release


def main():
    token = os.environ.pop("REVIEW_SERVICE_TOKEN", "")
    host = urllib.parse.urlsplit(URL)
    if not (
        token
        and os.environ.get("REVIEW_URL") == URL
        and host.scheme == "https"
        and re.fullmatch("[a-z0-9-]+[.][a-z0-9-]+[.]chatgpt[.]site", host.netloc)
        and not (host.path or host.query or host.fragment)
    ):
        raise SystemExit("Configure a private destination and its service secret")
    p = read("pipeline")
    if (
        checked(p)["version"] != os.environ["EXPECTED_VERSION"]
        or p["url"] != URL + "/api/train"
        or read("approval")["url"] != URL + "/api/approve"
    ):
        raise SystemExit("Wrong host or requested version")
    release(token)


if __name__ == "__main__":
    main()
