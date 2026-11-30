from typing import Any, Dict, List, Optional

from qdrant_client import QdrantClient
from qdrant_client.http import models as qmodels

from app.core.config import settings

_qdrant_client: Optional[QdrantClient] = None


def connect_qdrant() -> QdrantClient:
    global _qdrant_client
    if _qdrant_client is not None:
        return _qdrant_client

    if settings.QDRANT_CLUSTER_ENDPOINT:
        _qdrant_client = QdrantClient(
            url=settings.QDRANT_CLUSTER_ENDPOINT,
            api_key=settings.QDRANT_API_KEY,
            timeout=15,
            check_compatibility=False,
        )
    else:
        _qdrant_client = QdrantClient(":memory:")

    ensure_collection(_qdrant_client)
    print(f"[Qdrant] Connected › collection '{settings.QDRANT_COLLECTION_NAME}'")
    return _qdrant_client


def get_qdrant_client() -> QdrantClient:
    if _qdrant_client is None:
        return connect_qdrant()
    return _qdrant_client


def set_qdrant_client(client: Optional[QdrantClient]) -> None:
    global _qdrant_client
    _qdrant_client = client


def disconnect_qdrant() -> None:
    global _qdrant_client
    if _qdrant_client is not None:
        _qdrant_client.close()
        _qdrant_client = None
        print("[Qdrant] Connection closed.")


def ensure_collection(client: QdrantClient) -> None:
    name = settings.QDRANT_COLLECTION_NAME
    existing = [c.name for c in client.get_collections().collections]
    if name not in existing:
        client.create_collection(
            collection_name=name,
            vectors_config=qmodels.VectorParams(
                size=settings.EMBEDDING_DIM,
                distance=qmodels.Distance.COSINE,
            ),
        )

    index_schemas = {
        "document_id": qmodels.PayloadSchemaType.KEYWORD,
        "allowed_roles": qmodels.PayloadSchemaType.KEYWORD,
        "document_category": qmodels.PayloadSchemaType.KEYWORD,
        "is_active": qmodels.PayloadSchemaType.BOOL,
    }
    for field_name, schema_type in index_schemas.items():
        try:
            client.create_payload_index(
                collection_name=name,
                field_name=field_name,
                field_schema=schema_type,
            )
        except Exception:
            pass


def upsert_document_chunks(points: List[qmodels.PointStruct]) -> None:
    if not points:
        return
    client = get_qdrant_client()
    batch_size = 64
    for i in range(0, len(points), batch_size):
        client.upsert(
            collection_name=settings.QDRANT_COLLECTION_NAME,
            points=points[i : i + batch_size],
            wait=True,
        )


def search_authorized_chunks(
    query_vector: List[float],
    user_role: str,
    category: Optional[str] = None,
    limit: int = 5,
) -> List[Dict[str, Any]]:
    client = get_qdrant_client()
    must_conditions: List[qmodels.Condition] = [
        qmodels.FieldCondition(
            key="allowed_roles",
            match=qmodels.MatchAny(any=[user_role]),
        ),
        qmodels.FieldCondition(
            key="is_active",
            match=qmodels.MatchValue(value=True),
        ),
    ]
    if category:
        must_conditions.append(
            qmodels.FieldCondition(
                key="document_category",
                match=qmodels.MatchValue(value=category),
            )
        )

    query_filter = qmodels.Filter(must=must_conditions)
    response = client.query_points(
        collection_name=settings.QDRANT_COLLECTION_NAME,
        query=query_vector,
        query_filter=query_filter,
        limit=limit,
        with_payload=True,
    )

    results: List[Dict[str, Any]] = []
    for hit in response.points:
        payload = hit.payload or {}
        results.append(
            {
                "chunk_id": payload.get("chunk_id", str(hit.id)),
                "document_id": payload.get("document_id", ""),
                "document_name": payload.get("document_name", ""),
                "extracted_text": payload.get("extracted_text", ""),
                "page_number": payload.get("page_number", 1),
                "allowed_roles": payload.get("allowed_roles", []),
                "document_category": payload.get("document_category", ""),
                "score": float(hit.score) if hit.score is not None else 0.0,
            }
        )
    return results


def set_document_active_status(document_id: str, is_active: bool) -> None:
    client = get_qdrant_client()
    client.set_payload(
        collection_name=settings.QDRANT_COLLECTION_NAME,
        payload={"is_active": is_active},
        points=qmodels.FilterSelector(
            filter=qmodels.Filter(
                must=[
                    qmodels.FieldCondition(
                        key="document_id",
                        match=qmodels.MatchValue(value=document_id),
                    )
                ]
            )
        ),
    )


def delete_document_chunks(document_id: str) -> None:
    client = get_qdrant_client()
    client.delete(
        collection_name=settings.QDRANT_COLLECTION_NAME,
        points_selector=qmodels.FilterSelector(
            filter=qmodels.Filter(
                must=[
                    qmodels.FieldCondition(
                        key="document_id",
                        match=qmodels.MatchValue(value=document_id),
                    )
                ]
            )
        ),
        wait=True,
    )
