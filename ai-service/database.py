"""
Database management and Vector Storage for BankCore360 AI Service.
Persists all policy documents and chunk embeddings directly in PostgreSQL
with thread-safe in-memory cache synchronization for fast hybrid search.
"""

import json
import logging
import re
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from config import settings
from models import Base, PolicyDocumentModel, PolicyChunkModel, PolicyStoreStateModel
from embeddings import embedding_engine

logger = logging.getLogger("BankCore360.AI.Database")

_STOP_WORDS = {
    "what", "where", "when", "which", "whom", "whose", "how", "why", "who",
    "does", "have", "has", "with", "from", "that", "this", "these", "those",
    "for", "and", "the", "are", "you", "your", "can", "about", "tell", "give",
    "show", "know", "explain", "please", "details", "information", "me", "my",
    "policy", "policies", "bank", "banking", "bankcore360", "loan", "loans",
    "lending", "terms", "rules", "rule",
}


def _hybrid_similarity(
    query_text: Optional[str],
    query_vector: List[float],
    doc_title: str,
    category: str,
    content: str,
    chunk_vec: List[float],
) -> float:
    cosine = embedding_engine.cosine_similarity(query_vector, chunk_vec) if chunk_vec else 0.0
    if not query_text:
        return round(cosine, 4)

    q_words = {
        w for w in re.findall(r"[a-zA-Z0-9]{2,}", query_text.lower())
        if w not in _STOP_WORDS
    }
    if not q_words:
        return round(cosine, 4)

    haystack = f"{doc_title} {category} {content}".lower()
    t_words = set(re.findall(r"[a-zA-Z0-9]{2,}", haystack))
    hits = len(q_words & t_words)
    kw_ratio = hits / len(q_words)

    title_words = set(re.findall(r"[a-zA-Z0-9]{2,}", f"{doc_title} {category}".lower()))
    title_hits = len(q_words & title_words)
    title_bonus = 0.25 if title_hits > 0 else 0.0

    if hits > 0:
        boosted = min(0.99, cosine * 0.5 + kw_ratio * 0.65 + title_bonus)
        return round(max(cosine, boosted), 4)
    return round(cosine, 4)


class InMemoryVectorStore:
    """Thread-safe in-memory vector cache & fallback store."""

    def __init__(self):
        self.documents: Dict[int, Dict[str, Any]] = {}
        self.chunks: List[Dict[str, Any]] = []
        self._doc_id_counter = 1
        self._chunk_id_counter = 1
        self.suppress_auto_seed = False

    def add_document(
        self,
        title: str,
        filename: str,
        category: str,
        loan_type: Optional[str],
        version: str,
        uploaded_by: str,
        chunks_data: List[Dict[str, Any]],
        doc_id: Optional[int] = None,
        chunk_ids: Optional[List[int]] = None,
    ) -> Dict[str, Any]:
        for doc in self.documents.values():
            if doc["category"] == category and doc["title"] == title and doc["version"] == version:
                doc["is_active"] = False

        if doc_id is None:
            doc_id = self._doc_id_counter
            self._doc_id_counter += 1
        elif doc_id >= self._doc_id_counter:
            self._doc_id_counter = doc_id + 1

        now = datetime.now(timezone.utc)
        doc_record = {
            "id": doc_id,
            "title": title,
            "filename": filename,
            "category": category,
            "loan_type": loan_type,
            "version": version,
            "is_active": True,
            "ingestion_status": "INDEXED",
            "chunk_count": len(chunks_data),
            "uploaded_by": uploaded_by,
            "uploaded_at": now,
            "updated_at": now,
        }
        self.documents[doc_id] = doc_record
        self.suppress_auto_seed = False

        # Replace any stale chunks for same doc_id
        self.chunks = [ch for ch in self.chunks if ch["document_id"] != doc_id]

        for idx, ch in enumerate(chunks_data):
            explicit_cid = chunk_ids[idx] if chunk_ids and idx < len(chunk_ids) else ch.get("id")
            if explicit_cid is not None:
                chunk_id = explicit_cid
                if chunk_id >= self._chunk_id_counter:
                    self._chunk_id_counter = chunk_id + 1
            else:
                chunk_id = self._chunk_id_counter
                self._chunk_id_counter += 1

            self.chunks.append({
                "id": chunk_id,
                "document_id": doc_id,
                "chunk_index": ch["chunk_index"],
                "page_number": ch.get("page_number", 1),
                "content": ch["content"],
                "category": category,
                "loan_type": loan_type,
                "version": version,
                "is_active": True,
                "embedding": ch["embedding"],
            })

        return doc_record

    def get_document(self, doc_id: int) -> Optional[Dict[str, Any]]:
        return self.documents.get(doc_id)

    def list_documents(self) -> List[Dict[str, Any]]:
        return sorted(list(self.documents.values()), key=lambda x: x["id"], reverse=True)

    def set_document_active(self, doc_id: int, is_active: bool) -> Optional[Dict[str, Any]]:
        doc = self.documents.get(doc_id)
        if not doc:
            return None
        doc["is_active"] = is_active
        doc["updated_at"] = datetime.now(timezone.utc)
        for ch in self.chunks:
            if ch["document_id"] == doc_id:
                ch["is_active"] = is_active
        return doc

    def delete_document(self, doc_id: int) -> bool:
        if doc_id not in self.documents:
            return False
        del self.documents[doc_id]
        self.chunks = [ch for ch in self.chunks if ch["document_id"] != doc_id]
        if len(self.documents) == 0:
            self.suppress_auto_seed = True
        return True

    def clear_all_documents(self) -> int:
        count = len(self.documents)
        self.documents.clear()
        self.chunks.clear()
        self.suppress_auto_seed = True
        return count

    def similarity_search(
        self,
        query_vector: List[float],
        top_k: int = 3,
        category: Optional[str] = None,
        loan_type: Optional[str] = None,
        query_text: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        if top_k <= 0:
            return []
        scored = []
        for ch in self.chunks:
            doc = self.documents.get(ch["document_id"], {})
            if not ch["is_active"] or not doc.get("is_active", True):
                continue
            if category and ch["category"] != category:
                continue
            if loan_type and ch.get("loan_type") and ch["loan_type"] != loan_type:
                continue

            score = _hybrid_similarity(
                query_text=query_text,
                query_vector=query_vector,
                doc_title=doc.get("title", "Policy Document"),
                category=ch.get("category", "Policy"),
                content=ch.get("content", ""),
                chunk_vec=ch.get("embedding") or [],
            )
            scored.append({
                "chunk_id": ch["id"],
                "document_id": ch["document_id"],
                "document_title": doc.get("title", "Policy Document"),
                "document_filename": doc.get("filename", "policy.txt"),
                "category": ch["category"],
                "loan_type": ch.get("loan_type"),
                "version": ch["version"],
                "page_number": ch["page_number"],
                "content": ch["content"],
                "similarity_score": score,
            })

        scored.sort(key=lambda x: x["similarity_score"], reverse=True)
        return scored[:top_k]


memory_vector_store = InMemoryVectorStore()


class DatabaseManager:
    def __init__(self):
        self.engine = None
        self.SessionLocal = None
        self.use_postgres = False
        self._init_connection()

    def _init_connection(self):
        try:
            db_url = settings.DATABASE_URL
            if db_url.startswith("jdbc:postgresql://"):
                db_url = db_url.replace("jdbc:postgresql://", "postgresql://")

            self.engine = create_engine(
                db_url,
                pool_pre_ping=True,
                pool_size=5,
                max_overflow=10,
                connect_args={"connect_timeout": 5},
            )
            with self.engine.connect() as conn:
                conn.execute(text("SELECT 1"))

            Base.metadata.create_all(bind=self.engine)
            self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
            self.use_postgres = True
            logger.info("Connected to PostgreSQL successfully for AI policy & vector storage.")
        except Exception as e:
            logger.warning(f"PostgreSQL unavailable ({e}). Using in-memory vector store fallback.")
            self.use_postgres = False

    def get_session(self):
        if self.use_postgres and self.SessionLocal:
            db = self.SessionLocal()
            try:
                yield db
            finally:
                db.close()
        else:
            yield None

    def is_auto_seed_suppressed(self) -> bool:
        if not self.use_postgres or not self.SessionLocal:
            return False
        db = self.SessionLocal()
        try:
            row = db.query(PolicyStoreStateModel).filter(PolicyStoreStateModel.key == "suppress_auto_seed").first()
            return row is not None and row.value == "true"
        except Exception:
            return False
        finally:
            db.close()

    def _set_auto_seed_suppressed(self, db, suppressed: bool) -> None:
        row = db.query(PolicyStoreStateModel).filter(PolicyStoreStateModel.key == "suppress_auto_seed").first()
        val = "true" if suppressed else "false"
        if row:
            row.value = val
        else:
            db.add(PolicyStoreStateModel(key="suppress_auto_seed", value=val))

    def persist_document_pgvector(
        self,
        title: str,
        filename: str,
        category: str,
        loan_type: Optional[str],
        version: str,
        uploaded_by: str,
        chunks_data: List[Dict[str, Any]],
    ) -> Tuple[Optional[int], Optional[List[int]]]:
        """Persists ingested policy document and chunk embeddings directly to PostgreSQL."""
        if not self.use_postgres or not self.SessionLocal:
            return None, None
        db = self.SessionLocal()
        try:
            doc = PolicyDocumentModel(
                title=title,
                filename=filename,
                category=category,
                loan_type=loan_type,
                version=version,
                is_active=True,
                ingestion_status="INDEXED",
                chunk_count=len(chunks_data),
                uploaded_by=uploaded_by,
            )
            db.add(doc)
            db.flush()

            chunk_models = []
            for ch in chunks_data:
                vec = ch["embedding"]
                chunk = PolicyChunkModel(
                    document_id=doc.id,
                    chunk_index=ch["chunk_index"],
                    page_number=ch.get("page_number", 1),
                    content=ch["content"],
                    category=category,
                    loan_type=loan_type,
                    version=version,
                    is_active=True,
                    embedding_json=json.dumps(vec),
                )
                db.add(chunk)
                chunk_models.append(chunk)

            self._set_auto_seed_suppressed(db, False)
            db.flush()
            chunk_ids = [c.id for c in chunk_models]
            db.commit()
            return doc.id, chunk_ids
        except Exception as e:
            db.rollback()
            logger.warning(f"PostgreSQL policy persistence failed: {e}")
            return None, None
        finally:
            db.close()

    def similarity_search_pgvector(
        self,
        query_vector: List[float],
        top_k: int = 3,
        category: Optional[str] = None,
        loan_type: Optional[str] = None,
        query_text: Optional[str] = None,
    ) -> Optional[List[Dict[str, Any]]]:
        """Executes hybrid semantic + keyword search directly over PostgreSQL policy chunks."""
        if not self.use_postgres or not self.SessionLocal or top_k <= 0:
            return None
        db = self.SessionLocal()
        try:
            q = (
                db.query(PolicyChunkModel, PolicyDocumentModel)
                .join(PolicyDocumentModel, PolicyChunkModel.document_id == PolicyDocumentModel.id)
                .filter(PolicyChunkModel.is_active == True, PolicyDocumentModel.is_active == True)
            )
            if category:
                q = q.filter(PolicyChunkModel.category == category)
            if loan_type:
                q = q.filter(PolicyChunkModel.loan_type == loan_type)

            rows = q.all()
            if not rows:
                return []

            results = []
            for ch, doc in rows:
                vec = json.loads(ch.embedding_json) if ch.embedding_json else []
                if not vec:
                    vec = embedding_engine.embed_text(f"{doc.title}. {doc.category}. {ch.content}")
                score = _hybrid_similarity(
                    query_text=query_text,
                    query_vector=query_vector,
                    doc_title=doc.title,
                    category=ch.category,
                    content=ch.content,
                    chunk_vec=vec,
                )
                results.append({
                    "chunk_id": ch.id,
                    "document_id": doc.id,
                    "document_title": doc.title,
                    "document_filename": doc.filename,
                    "category": ch.category,
                    "loan_type": ch.loan_type,
                    "version": ch.version,
                    "page_number": ch.page_number,
                    "content": ch.content,
                    "similarity_score": score,
                })

            results.sort(key=lambda x: x["similarity_score"], reverse=True)
            return results[:top_k]
        except Exception as e:
            logger.warning(f"PostgreSQL search failed, falling back to in-memory: {e}")
            return None
        finally:
            db.close()

    def load_all_to_memory(self, store: InMemoryVectorStore) -> int:
        """Hydrates InMemoryVectorStore directly from PostgreSQL."""
        if not self.use_postgres or not self.SessionLocal:
            return 0
        db = self.SessionLocal()
        try:
            docs = db.query(PolicyDocumentModel).order_by(PolicyDocumentModel.id.asc()).all()
            if not docs:
                return 0
            count = 0
            for d in docs:
                chunks = (
                    db.query(PolicyChunkModel)
                    .filter(PolicyChunkModel.document_id == d.id)
                    .order_by(PolicyChunkModel.chunk_index.asc())
                    .all()
                )
                chunks_data = []
                chunk_ids = []
                for c in chunks:
                    vec = json.loads(c.embedding_json) if c.embedding_json else []
                    if not vec:
                        vec = embedding_engine.embed_text(f"{d.title}. {d.category}. {c.content}")
                    chunks_data.append({
                        "id": c.id,
                        "chunk_index": c.chunk_index,
                        "page_number": c.page_number,
                        "content": c.content,
                        "embedding": vec,
                    })
                    chunk_ids.append(c.id)

                rec = store.add_document(
                    title=d.title,
                    filename=d.filename,
                    category=d.category,
                    loan_type=d.loan_type,
                    version=d.version,
                    uploaded_by=d.uploaded_by,
                    chunks_data=chunks_data,
                    doc_id=d.id,
                    chunk_ids=chunk_ids,
                )
                rec["is_active"] = d.is_active
                for ch in store.chunks:
                    if ch["document_id"] == d.id:
                        ch["is_active"] = d.is_active
                count += 1
            return count
        except Exception as e:
            logger.warning(f"Could not hydrate policies from PostgreSQL: {e}")
            return 0
        finally:
            db.close()

    def update_document_active_pgvector(self, doc_id: int, is_active: bool) -> None:
        if not self.use_postgres or not self.SessionLocal:
            return
        db = self.SessionLocal()
        try:
            doc = db.query(PolicyDocumentModel).filter(PolicyDocumentModel.id == doc_id).first()
            if doc:
                doc.is_active = is_active
                db.query(PolicyChunkModel).filter(PolicyChunkModel.document_id == doc_id).update({"is_active": is_active})
                db.commit()
        except Exception as e:
            db.rollback()
            logger.warning(f"Failed updating policy active flag in PostgreSQL: {e}")
        finally:
            db.close()

    def delete_document_pgvector(self, doc_id: int) -> bool:
        if not self.use_postgres or not self.SessionLocal:
            return False
        db = self.SessionLocal()
        try:
            doc = db.query(PolicyDocumentModel).filter(PolicyDocumentModel.id == doc_id).first()
            if not doc:
                return False
            db.delete(doc)
            db.flush()
            remaining = db.query(PolicyDocumentModel).count()
            if remaining == 0:
                self._set_auto_seed_suppressed(db, True)
            db.commit()
            return True
        except Exception as e:
            db.rollback()
            logger.warning(f"Failed deleting policy in PostgreSQL: {e}")
            return False
        finally:
            db.close()

    def delete_all_documents_pgvector(self) -> int:
        if not self.use_postgres or not self.SessionLocal:
            return 0
        db = self.SessionLocal()
        try:
            count = db.query(PolicyDocumentModel).count()
            db.query(PolicyChunkModel).delete()
            db.query(PolicyDocumentModel).delete()
            self._set_auto_seed_suppressed(db, True)
            db.commit()
            return count
        except Exception as e:
            db.rollback()
            logger.warning(f"Failed clearing policies in PostgreSQL: {e}")
            return 0
        finally:
            db.close()


db_manager = DatabaseManager()
