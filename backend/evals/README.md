# Evals

Per `docs/design.md` §9. Run from `backend/` with the venv active.

## Retrieval — `retrieval.py`

Measures **recall@k** of `rag.hybrid_search`: for each question, does the expected
document appear in the top-k retrieved chunks?

1. Get your real notes into the corpus first (Drive sync, or `POST /upload`).
2. Write ~30 pairs in `retrieval_pairs.jsonl`, one per line:
   ```json
   {"q": "How do you find total resistance in a parallel circuit?", "doc": "Circuits"}
   ```
   `doc` is a case-insensitive substring of the expected document's title.
3. Run:
   ```bash
   python -m evals.retrieval            # k=6 (the production value), throttled
   python -m evals.retrieval --k 2      # smaller k is stricter on a tiny corpus
   ```

**Voyage rate limit:** the free tier is 3 requests/min and each question is one
embedding call, so `--delay` defaults to ~21s between queries (≈30 pairs → ~10 min).
Add a payment method on the Voyage dashboard (the 200M free tokens still apply) to
run with `--delay 0`.

**Interpreting recall@6:** it's only meaningful once the corpus has enough distinct
documents that the top 6 chunks *can* miss the target. With just a handful of chunks,
every query returns everything and recall is trivially 100% — grow the corpus.

## Routing — `routing.py`

Labeled prompts → expected agent set, scored by exact-set match. Uses
`dispatch.classify` (the routing decision only — **no tickets are persisted**), so it
is safe to run against a live system.

```bash
python -m evals.routing     # exits non-zero if accuracy < 90%
```

Cases in `routing_cases.jsonl`: `{"q": "...", "expect": ["ops"]}`, multi-part lists
every agent (`["chalk","scout"]`), and `["clarify"]` for too-vague-to-route. Currently
42 cases at **100%** (2026-07-11); grow toward ~60. This test caught the router
over-clarifying planning/organize requests — re-run it after any change to Dispatch's
prompt.
