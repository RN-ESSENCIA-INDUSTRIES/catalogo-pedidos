"""Compatibility entrypoint for the current, faithful TEST build."""
import subprocess
import sys
from pathlib import Path
if __name__ == "__main__":
    script=Path(__file__).with_name("faithful-browser.py")
    raise SystemExit(subprocess.call([sys.executable,str(script),*sys.argv[1:]]))
