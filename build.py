#!/usr/bin/env python3
"""Build the single-file game from src/.

src/index.html is the shell (markup, CSS, the inlined three.js, the inline car data).
src/track.js, src/race3d.js and src/game.js are the game's own modules. The build
splices each module into the shell's matching <script> block, so the shipped file
stays one self-contained page and the sources stay readable and diffable.

Run:  python3 build.py [out]        (default dist/index.html)
"""
import io, os, sys

SRC = "src"
OUT = sys.argv[1] if len(sys.argv) > 1 else "dist/index.html"
MODULES = [
    ("track.js", "/* ===== TRACK:"),
    ("race3d.js", "/* ===== RACE3D:"),
    ("game.js", "/* Traffic Weave - a one-thumb"),
]

def find(name):
    """src/<name> if the source tree is present, else the copy at the repo root."""
    for cand in (os.path.join(SRC, name), name):
        if os.path.exists(cand):
            return cand
    raise SystemExit("missing source file: " + name)


shell = io.open(find("index.html"), encoding="utf-8").read()
for name, header in MODULES:
    i = shell.index(header)                      # assert: the block is there
    a = shell.index(">", shell.rindex("<script", 0, i)) + 1
    b = shell.index("</script>", i)
    body = io.open(find(name), encoding="utf-8").read()
    assert "</script" not in body, name + " contains a closing script tag"
    shell = shell[:a] + body + shell[b:]
    print("spliced", name, len(body))

assert "wowsug" in shell, "suggestion box missing from the build"
assert "ff97c95c78046e232e10a59b5588ff5a" in shell, "bottom banner tag missing from the build"
d = os.path.dirname(OUT)
if d:
    os.makedirs(d, exist_ok=True)
io.open(OUT, "w", encoding="utf-8").write(shell)
print("wrote", OUT, len(shell))
