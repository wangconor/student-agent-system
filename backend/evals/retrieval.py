"""Retrieval eval — recall@k of hybrid_search against expected-doc pairs.

Pairs live in evals/retrieval_pairs.jsonl (one JSON object per line):

    {"q": "a question you'd actually ask", "doc": "substring of the expected doc title"}

`doc` is matched case-insensitively as a substring of each retrieved chunk's
document title, so "circuits" matches "Physics - Circuits.pdf". Write ~30 pairs
from your REAL notes once they're in the corpus (see evals/README.md).

Run (from backend/):
    python -m evals.retrieval                 # k=6, throttled for Voyage free tier
    python -m evals.retrieval --k 6 --delay 21
    python -m evals.retrieval --k 2 --delay 21 # smaller k discriminates on a tiny corpus

recall@k = fraction of questions whose expected doc appears in the top-k chunks.

Note on rate limits: Voyage's free tier is 3 requests/min, and each question is
one embedding call, so the default --delay keeps us under that. Add a payment
method (free tokens still apply) to drop --delay to 0 and run all 30 fast.
"""
import argparse
import asyncio
import json
import pathlib
import sys

# Make `app` importable when run as `python -m evals.retrieval` from backend/.
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from app import rag  # noqa: E402

PAIRS_FILE = pathlib.Path(__file__).with_name("retrieval_pairs.jsonl")


def load_pairs(path: pathlib.Path = PAIRS_FILE) -> list[dict]:
    pairs: list[dict] = []
    if not path.exists():
        return pairs
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        pairs.append(json.loads(line))
    return pairs


async def _search_with_backoff(q: str, k: int, retries: int = 3) -> list[dict]:
    for attempt in range(retries):
        try:
            return await rag.hybrid_search(q, k=k)
        except Exception as e:  # Voyage RateLimitError on the free tier — back off once
            if "RateLimit" in type(e).__name__ and attempt < retries - 1:
                await asyncio.sleep(25)
                continue
            raise
    return []


async def evaluate(pairs: list[dict], k: int = 6, delay: float = 21.0):
    rows = []
    for i, p in enumerate(pairs):
        if i > 0 and delay:
            await asyncio.sleep(delay)
        res = await _search_with_backoff(p["q"], k)
        titles = [r["title"] for r in res]
        want = p["doc"].lower()
        hit = any(want in (t or "").lower() for t in titles)
        rows.append({"q": p["q"], "doc": p["doc"], "hit": hit, "titles": titles})
    recall = sum(r["hit"] for r in rows) / len(rows) if rows else 0.0
    return recall, rows


async def main() -> None:
    ap = argparse.ArgumentParser(description="recall@k for hybrid_search")
    ap.add_argument("--k", type=int, default=6)
    ap.add_argument("--delay", type=float, default=21.0,
                    help="seconds between queries (Voyage free tier = 3 req/min)")
    args = ap.parse_args()

    pairs = load_pairs()
    if not pairs:
        print(f"No pairs found in {PAIRS_FILE}. Add some (see evals/README.md).")
        return

    print(f"Evaluating {len(pairs)} pair(s), k={args.k}, delay={args.delay}s\n")
    recall, rows = await evaluate(pairs, k=args.k, delay=args.delay)
    for r in rows:
        mark = "OK  " if r["hit"] else "MISS"
        print(f"  [{mark}] want~{r['doc']!r:22} q={r['q'][:52]!r}")
        if not r["hit"]:
            print(f"          got titles: {r['titles']}")
    hits = sum(r["hit"] for r in rows)
    print(f"\nrecall@{args.k} = {recall:.1%}  ({hits}/{len(rows)})")


if __name__ == "__main__":
    asyncio.run(main())
