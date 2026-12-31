"""Replay the recorded terminal frames as MP4, preserving timestamps and text.
Requires FFmpeg with the subtitles filter, DejaVu Sans Mono, Inter and Lato.
"""

import itertools
import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory


def ass_time(t):
    cs = round(t * 100)
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def ass_colour(rgb):
    return rgb[4:6] + rgb[2:4] + rgb[0:2]


def render(source, target):
    events = [json.loads(s) for s in source.read_text(encoding="utf8").splitlines()][1:]
    t = events[-1][0]
    assert 20 < t <= 300 and events[-1][2] == "\r"
    style = """[Script Info]
ScriptType: v4.00+
PlayResX: 1600
PlayResY: 1000
WrapStyle: 2
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Base,DejaVu Sans Mono,29,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    colors = {
        "36": "66E1CB",
        "97": "FBFFFF",
        "90": "9DB4C9",
        "37": "E4EDF5",
        "32": "7EEDBA",
        "33": "FFC27A",
        "96": "DBEEFF",
    }
    rows = []
    for (time, _, frame), (end, _, _) in itertools.pairwise(events):
        assert frame.startswith("\033[2J\033[H")
        screen = frame.removeprefix("\033[2J\033[H").split("\r\n")
        for i, raw in enumerate(screen):
            key, s = re.fullmatch(r"  \x1b\[(\d+)m(.*)\x1b\[0m", raw).groups()
            if not s.strip() or key == "90" and "─" in s:
                continue
            assert len(s) <= 81
            x = 82
            y = 165 + (i - 3) * 38
            font = "DejaVu Sans Mono"
            size = 30
            bold = 0
            if i == 0:
                y, size, bold = 35, 25, 1
            elif i == 1:
                y, size, bold, font = 76, 45, 1, "Inter"
            elif key == "90":
                y, size = 934, 23
            elif key == "96":
                y, size, bold, font = 777 + (i - 19) * 40, 34, 1, "Lato"
            elif key in ("32", "33", "36"):
                bold = 1
            s = s.replace("{", r"\{").replace("}", r"\}")
            style += f"Dialogue: 0,{ass_time(time)},{ass_time(end)},Base,,0,0,0,,"
            style += (
                rf"{{\pos({x},{y})\fn{font}\fs{size}\b{bold}\c&H{ass_colour(colors[key])}&}}"
                + s
                + "\n"
            )
            if i == 1:
                rows.append([time, end, s])
    with TemporaryDirectory() as tmp:
        Path(tmp, "terminal.ass").write_text(style, encoding="utf-8")
        vf = "drawbox=x=0:y=0:w=1600:h=8:color=0x38C2A5:t=fill,drawbox=x=82:y=142:w=1436:h=2:color=0x36536A:t=fill,drawbox=x=52:y=750:w=1496:h=161:color=0x173C56:t=fill,drawbox=x=52:y=750:w=6:h=161:color=0x38C2A5:t=fill,ass=terminal.ass"
        subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "lavfi",
                "-i",
                f"color=c=0x0A2032:size=1600x1000:rate=8:duration={t}",
                "-vf",
                vf,
                "-c:v",
                "libx264",
                "-threads",
                "3",
                "-preset",
                "fast",
                "-crf",
                "16",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(target.resolve()),
            ],
            check=True,
            cwd=tmp,
        )
    print("Recorded duration", t)
    print("\n".join(f"{x:5.1f}  {s}" for x, _, s in rows))


if __name__ == "__main__":
    render(Path("evidence/cloud/demo.cast"), Path("evidence/Arrears_Cloud_Demo.mp4"))
