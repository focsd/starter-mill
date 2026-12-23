"""Launcher for the Starter Mill agent installer. The program itself is JavaScript and needs Node.js."""
import shutil
import subprocess
import sys
from pathlib import Path

MINIMUM_NODE = 22


def main() -> int:
    node = shutil.which("node")
    if node is None:
        print(f"starter-mill needs Node.js {MINIMUM_NODE} or newer on PATH: https://nodejs.org", file=sys.stderr)
        return 1
    found = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip()
    major = found.lstrip("v").split(".")[0]
    if not major.isdigit() or int(major) < MINIMUM_NODE:
        print(f"starter-mill needs Node.js {MINIMUM_NODE} or newer, found {found or 'an unknown version'}", file=sys.stderr)
        return 1
    script = Path(__file__).resolve().parent / "js" / "starter-mill.mjs"
    try:
        return subprocess.call([node, str(script), *sys.argv[1:]])
    except KeyboardInterrupt:
        return 130
