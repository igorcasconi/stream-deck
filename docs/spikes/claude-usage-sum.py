"""Independent check of the Claude usage card (C14): sums the Claude Code transcripts the way
the agent should (dedupe by message id + request id, input + output + cache creation, no cache
reads) and prints today and the week. Reads local files only.

  python3 -I docs/spikes/claude-usage-sum.py                     # week = last 7 days
  python3 -I docs/spikes/claude-usage-sum.py 2026-12-13T21:00:01Z  # week = official window start
"""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

root = Path.home() / ".claude" / "projects"
now = datetime.now(timezone.utc)
week_start = datetime.fromisoformat(sys.argv[1].replace("Z", "+00:00")) if len(sys.argv) > 1 else now - timedelta(days=7)
day_start = datetime.now().astimezone().replace(hour=0, minute=0, second=0, microsecond=0)

entries = {}
for file in root.rglob("*.jsonl"):
    if datetime.fromtimestamp(file.stat().st_mtime, timezone.utc) < week_start:
        continue
    for line in file.read_text(errors="replace").splitlines():
        try:
            row = json.loads(line)
            message = row["message"]
            usage = message["usage"]
            ts = datetime.fromisoformat(row["timestamp"].replace("Z", "+00:00"))
            key = f'{message["id"]}:{row.get("requestId") or ""}'
        except (ValueError, KeyError, TypeError):
            continue
        tokens = sum(usage.get(k) or 0 for k in ("input_tokens", "output_tokens", "cache_creation_input_tokens"))
        entries[key] = (ts, tokens)


def total(start):
    return sum(tokens for ts, tokens in entries.values() if start <= ts <= now)


def short(n):
    for suffix, size in (("B", 1e9), ("M", 1e6), ("k", 1e3)):
        if n >= size:
            return f"{round(n / size, 1):g}{suffix}"
    return str(n)


for label, start in (("Hoje", day_start), ("Semana", week_start)):
    print(f"{label}: {total(start)} (~{short(total(start))}) desde {start.isoformat(timespec='seconds')}")
