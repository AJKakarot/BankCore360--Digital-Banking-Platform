"""
Deterministic 2D semantic projection for Vector Constellation visualization.
Uses fixed orthogonal Johnson-Lindenstrauss basis vectors over 384D embeddings
so chunks and live queries share a stable 2D coordinate space.
"""

import math
from typing import Any, Dict, List, Optional
from database import memory_vector_store


def project_embedding_2d(vec: List[float]) -> Dict[str, float]:
    """Projects a normalized embedding vector deterministically into 2D space [5, 95]."""
    if not vec:
        return {"x": 50.0, "y": 50.0}

    n = len(vec)
    x_sum = 0.0
    y_sum = 0.0
    for i, val in enumerate(vec):
        # Deterministic orthogonal harmonic weights across embedding dimensions
        angle_x = (i * 1.61803398875) * math.pi
        angle_y = (i * 2.71828182845) * math.pi
        x_sum += val * math.cos(angle_x)
        y_sum += val * math.sin(angle_y)

    scale = math.sqrt(max(n, 1)) * 0.18
    x = 50.0 + 45.0 * math.tanh(x_sum / scale)
    y = 50.0 + 45.0 * math.tanh(y_sum / scale)
    return {"x": round(float(x), 2), "y": round(float(y), 2)}


def build_vector_space_payload(highlight_doc_id: Optional[int] = None) -> Dict[str, Any]:
    """Returns 2D coordinates and metadata for all active policy chunks."""
    active_docs = {
        doc_id: doc
        for doc_id, doc in memory_vector_store.documents.items()
        if doc.get("is_active")
    }
    points: List[Dict[str, Any]] = []

    for ch in memory_vector_store.chunks:
        doc_id = ch.get("document_id")
        if not ch.get("is_active") or doc_id not in active_docs:
            continue
        doc = active_docs[doc_id]
        coords = project_embedding_2d(ch.get("embedding") or [])
        content = (ch.get("content") or "").strip()
        points.append({
            "chunkId": ch.get("id"),
            "documentId": doc_id,
            "title": doc.get("title", "Policy"),
            "category": ch.get("category") or doc.get("category", "Policy"),
            "chunkIndex": ch.get("chunk_index", 0),
            "preview": content[:180] + ("..." if len(content) > 180 else ""),
            "x": coords["x"],
            "y": coords["y"],
            "isNew": highlight_doc_id is not None and doc_id == highlight_doc_id,
        })

    return {
        "totalDocuments": len(active_docs),
        "totalChunks": len(points),
        "points": points,
    }
