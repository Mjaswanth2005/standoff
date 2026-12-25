from __future__ import annotations

import argparse

from src.voice import speak


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mock", action="store_true")
    args = parser.parse_args()
    line = "मैं आपको ₹2,000 का best deal दे सकता हूँ।"
    for mood in ("friendly", "stubborn", "annoyed", "worried", "pleased"):
        if args.mock:
            print(f"{mood}: cached preview unavailable in mock mode")
        else:
            path = speak(line, mood, "shubh_hi_customer")
            print(f"{mood}: {path}")


if __name__ == "__main__":
    main()
