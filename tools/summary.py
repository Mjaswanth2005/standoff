from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path


def summarize() -> dict:
    scores = list(csv.DictReader(open("data/scores.csv", encoding="utf-8"))) if Path("data/scores.csv").exists() else []
    feedback = list(csv.DictReader(open("data/feedback.csv", encoding="utf-8"))) if Path("data/feedback.csv").exists() else []

    first = [int(row["score"]) for row in scores if row.get("game_number") == "1"]
    third = [int(row["score"]) for row in scores if row.get("game_number") == "3"]
    grouped = defaultdict(lambda: [0, 0])
    for row in feedback:
        key = f"{row.get('model')}|{row.get('mood')}|{row.get('speaker')}"
        grouped[key][1] += 1
        grouped[key][0] += 1 if row.get("convincing", "").lower() in ("yes", "true", "1") else 0

    return {
        "games_played": len(scores),
        "average_first": round(sum(first) / len(first), 1) if first else None,
        "average_third": round(sum(third) / len(third), 1) if third else None,
        "feedback": {
            key: {"convincing_share": round(values[0] / values[1], 3), "sample_size": values[1]}
            for key, values in grouped.items()
        },
    }


if __name__ == "__main__":
    print(summarize())
