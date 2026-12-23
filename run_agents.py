"""Run the two agents in separate processes. Each run gets its own directory."""
from argparse import ArgumentParser
from datetime import datetime
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parent


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, nargs="?", default=ROOT / "zippto_night_owl_v1.1.zip")
    parser.add_argument("--run", type=Path, default=ROOT / "runs" / datetime.now().strftime("%Y%m%d_%H%M%S_%f"))
    args = parser.parse_args()
    source = args.archive.resolve(strict=True)
    run = args.run.resolve()
    run.mkdir(parents=True, exist_ok=False)
    for agent in ("cleaner", "checker"):
        print(f"Starting {agent}...", flush=True)
        result = subprocess.run([sys.executable, "-B", "-m", f"agents.{agent}", source, run], cwd=ROOT)
        if result.returncode:
            sys.exit(f"{agent} failed. Do not use the files in {run}.")


if __name__ == "__main__":
    main()
