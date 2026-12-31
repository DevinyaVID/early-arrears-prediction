"""Assemble a static copy of the private evidence and a clean, portable source snapshot."""

import json
import shutil
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def main():
    root = Path("dist")
    manifest = Path(".openai/hosting.json")
    config = json.loads(manifest.read_text())
    if (
        config.get("static", {}).get("directory") != "dist"
        or config.get("r2") is not None
    ):
        raise SystemExit("Expected archive mode with disconnected storage")
    if root.is_symlink():
        raise SystemExit("Refusing linked build output")
    if root.exists():
        shutil.rmtree(root)
    root.mkdir()
    shutil.copyfile("website/index.html", root / "index.html")
    shutil.copyfile("website/poster.jpg", root / "poster.jpg")
    for directory in ["docs", "evidence"]:
        shutil.copytree(directory, root / directory)
    with ZipFile(
        root / "ArrearsReview_Cloud.zip", "w", compression=ZIP_DEFLATED, compresslevel=9
    ) as z:
        for rel in Path("scripts/source-files.txt").read_text().splitlines():
            file = Path(rel)
            if (
                file.is_absolute()
                or ".." in file.parts
                or any(p.is_symlink() for p in (file, *file.parents))
                or not file.is_file()
            ):
                raise ValueError("Unsafe or missing file " + rel)
            z.write(file, "ArrearsReview/" + rel)
    print("Packaged a static review with no active inference routes.")


if __name__ == "__main__":
    main()
