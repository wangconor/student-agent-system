"""Routing golden-set eval — accuracy of Dispatch's classification.

Uses dispatch.classify (the routing decision only — NO tickets are persisted), so it
is safe to run against a live system with a worker polling. Compares the set of
agents Dispatch would ticket against the labeled expectation for each case.

Cases live in evals/routing_cases.jsonl:
    {"q": "prompt", "expect": ["ops"]}                 # single agent
    {"q": "prompt", "expect": ["chalk", "scout"]}      # multi-part (unordered)
    {"q": "prompt", "expect": ["clarify"]}             # too vague -> asks a question

Run (from backend/):
    python -m evals.routing

Target: >=90% exact-set accuracy (docs/design.md 9).
"""
import asyncio
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from app.agents import dispatch  # noqa: E402

CASES_FILE = pathlib.Path(__file__).with_name("routing_cases.jsonl")


def load_cases(path: pathlib.Path = CASES_FILE) -> list[dict]:
    cases = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            cases.append(json.loads(line))
    return cases


def _got(plan: dict) -> list[str]:
    agents = sorted({t["assigned_to"] for t in plan["tickets"]})
    if agents:
        return agents
    return ["clarify"] if plan.get("clarify") else ["none"]


async def main() -> None:
    cases = load_cases()
    print(f"Routing eval: {len(cases)} cases\n")
    hits, misses = 0, []
    for c in cases:
        plan = await dispatch.classify(c["q"])
        got = _got(plan)
        want = sorted(set(c["expect"]))
        if got == want:
            hits += 1
        else:
            misses.append((c["q"], want, got))

    for q, want, got in misses:
        print(f"  MISS want={want} got={got}  | {q[:56]}")
    acc = hits / len(cases) if cases else 0.0
    print(f"\nrouting accuracy = {acc:.1%}  ({hits}/{len(cases)})   target >=90%")
    if acc < 0.90:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
