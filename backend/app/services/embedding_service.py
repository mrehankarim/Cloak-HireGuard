import os
from typing import List, Optional

os.environ.setdefault("TRANSFORMERS_NO_TF", "1")
os.environ.setdefault("USE_TF", "0")

from app.core.config import settings

_embedder = None


def get_embedder():
    global _embedder
    if _embedder is None:
        from sentence_transformers import SentenceTransformer

        _embedder = SentenceTransformer(settings.EMBEDDING_MODEL)
    return _embedder


def set_embedder(embedder: Optional[object]) -> None:
    global _embedder
    _embedder = embedder


def embed_texts(texts: List[str]) -> List[List[float]]:
    if not texts:
        return []
    model = get_embedder()
    vectors = model.encode(texts, normalize_embeddings=True)
    return [vec.tolist() if hasattr(vec, "tolist") else list(vec) for vec in vectors]


def embed_query(text: str) -> List[float]:
    return embed_texts([text])[0]
