"""Chunking, embedding, ingestion, and hybrid retrieval (vector + BM25, RRF)."""
import voyageai

from . import db
from .config import settings

_voyage = voyageai.AsyncClient(api_key=settings.voyage_api_key) if settings.voyage_api_key else None

CHUNK_CHARS = 2800   # ~700 tokens
OVERLAP = 280


def chunk_text(text: str) -> list[str]:
    text = text.strip()
    chunks, start = [], 0
    while start < len(text):
        end = min(start + CHUNK_CHARS, len(text))
        # try to break on a paragraph or sentence boundary
        if end < len(text):
            for sep in ("\n\n", ". ", "\n"):
                cut = text.rfind(sep, start + CHUNK_CHARS // 2, end)
                if cut != -1:
                    end = cut + len(sep)
                    break
        chunks.append(text[start:end].strip())
        start = max(end - OVERLAP, start + 1)
        if end == len(text):
            break
    return [c for c in chunks if c]


async def embed(texts: list[str]) -> list[list[float]]:
    if _voyage is None:
        raise RuntimeError("VOYAGE_API_KEY not set")
    out = await _voyage.embed(texts, model=settings.embedding_model)
    return out.embeddings


def _vec(v: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


async def ingest_document(*, source: str, source_id: str | None, source_hash: str | None,
                          title: str, text: str, course_tag: str | None = None) -> str:
    doc = await db.fetchrow(
        """insert into documents (source, source_id, source_hash, title, course_tag)
           values ($1,$2,$3,$4,$5)
           on conflict (source, source_id) do update
             set source_hash = $3, title = $4, ingested_at = now()
           returning id""",
        source, source_id, source_hash, title, course_tag,
    )
    doc_id = doc["id"]
    await db.execute("delete from chunks where doc_id = $1", doc_id)  # re-ingest cleanly
    pieces = chunk_text(text)
    if not pieces:
        return str(doc_id)
    vectors = await embed(pieces)
    for i, (piece, vec) in enumerate(zip(pieces, vectors)):
        tags = [course_tag] if course_tag else []
        await db.execute(
            "insert into chunks (doc_id, seq, text, embedding, tags) values ($1,$2,$3,$4::vector,$5)",
            doc_id, i, piece, _vec(vec), tags,
        )
    return str(doc_id)


async def hybrid_search(query: str, k: int = 6) -> list[dict]:
    """Vector top-20 ∪ BM25 top-20 → reciprocal rank fusion → top k."""
    qvec = (await embed([query]))[0]
    vec_rows = await db.fetch(
        """select c.id, c.text, c.doc_id, d.title, d.source
           from chunks c join documents d on d.id = c.doc_id
           where c.embedding is not null
           order by c.embedding <=> $1::vector limit 20""",
        _vec(qvec),
    )
    bm_rows = await db.fetch(
        """select c.id, c.text, c.doc_id, d.title, d.source
           from chunks c join documents d on d.id = c.doc_id
           where c.tsv @@ plainto_tsquery('english', $1)
           order by ts_rank(c.tsv, plainto_tsquery('english', $1)) desc limit 20""",
        query,
    )
    scores: dict[int, float] = {}
    meta: dict[int, dict] = {}
    for rows in (vec_rows, bm_rows):
        for rank, r in enumerate(rows):
            scores[r["id"]] = scores.get(r["id"], 0.0) + 1.0 / (60 + rank)  # RRF
            meta[r["id"]] = {"chunk_id": r["id"], "doc_id": str(r["doc_id"]),
                             "title": r["title"], "source": r["source"], "text": r["text"]}
    top = sorted(scores, key=scores.get, reverse=True)[:k]
    return [meta[i] for i in top]


def as_context(results: list[dict]) -> str:
    """Wrap retrieved chunks as untrusted data blocks with doc ids for citation."""
    blocks = []
    for r in results:
        blocks.append(
            f'<data doc_id="{r["doc_id"]}" title="{r["title"]}" source="{r["source"]}">\n'
            f'{r["text"]}\n</data>'
        )
    return "\n\n".join(blocks)
