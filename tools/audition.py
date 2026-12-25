from __future__ import annotations

import argparse
from pathlib import Path

from src.voice import speak


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mock", action="store_true")
    args = parser.parse_args()
    line = "Main aapko ₹2,000 ka best deal de sakta hoon."
    output = Path("data/auditions")
    output.mkdir(parents=True, exist_ok=True)
    for mood in ("friendly", "stubborn", "annoyed", "worried", "pleased"):
        if args.mock:
            print(f"{mood}: cached preview unavailable in mock mode")
        else:
            path = speak(line, mood, "shubh_hi_customer")
            print(f"{mood}: {path}")


if __name__ == "__main__":
    main()
