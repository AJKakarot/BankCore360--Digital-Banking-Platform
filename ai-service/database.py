"""
Database management and Vector Storage for BankCore360 AI Service.
Supports PostgreSQL with pgvector, and transparent in-memory vector fallback.
"""

import json
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from config import settings
from models import Base, PolicyDocumentModel, PolicyChunkModel
from embeddings import embedding_engine

logger = logging.getLogger("BankCore360.AI.Database")

class InMemoryVectorStore:
    """Thread-safe in-memory vector store fallback."""
    def __init__(self):
        self.documents: Dict[int, Dict[str, Any]] = {}
        self.chunks: List[Dict[str, Any]] = []
        self._doc_id_counter = 1
        self._chunk_id_counter = 1
        self.suppress_auto_seed = False

    def add_document(self, title: str, filename: str, category: str, loan_type: Optional[str],
                     version: str, uploaded_by: str, chunks_data: List[Dict[str, Any]],
                     doc_id: Optional[int] = None) -> Dict[str, Any]:
        # Deactivate previous versions of same category/loan_type if updated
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
            "updated_at": now
        }
        self.documents[doc_id] = doc_record

        for ch in chunks_data:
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
                "embedding": ch["embedding"]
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

    def similarity_search(self, query_vector: List[float], top_k: int = 3,
                          category: Optional[str] = None, loan_type: Optional[str] = None) -> List[Dict[str, Any]]:
        scored = []
        for ch in self.chunks:
            if not ch["is_active"]:
                continue
            if category and ch["category"] != category:
                continue
            if loan_type and ch.get("loan_type") and ch["loan_type"] != loan_type:
                continue

            score = embedding_engine.cosine_similarity(query_vector, ch["embedding"])
            doc = self.documents.get(ch["document_id"], {})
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
                "similarity_score": round(score, 4)
            })

        scored.sort(key=lambda x: x["similarity_score"], reverse=True)
        return scored[:top_k]

# Global store instance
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
            # Handle jdbc prefix if present
            if db_url.startswith("jdbc:postgresql://"):
                db_url = db_url.replace("jdbc:postgresql://", "postgresql://")
            
            self.engine = create_engine(
                db_url,
                pool_pre_ping=True,
                pool_size=5,
                max_overflow=10,
                connect_args={"connect_timeout": 3}
            )
            with self.engine.connect() as conn:
                if settings.USE_PGVECTOR:
                    try:
                        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
                        conn.commit()
                        logger.info("PostgreSQL pgvector extension verified/enabled.")
                    except Exception as e:
                        logger.warning(f"pgvector extension not enabled: {e}")
                
                Base.metadata.create_all(bind=self.engine)
                self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
                self.use_postgres = True
                logger.info("Connected to PostgreSQL successfully.")
        except Exception as e:
            logger.info(f"PostgreSQL unavailable ({e}). Using thread-safe in-memory vector store.")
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

    def persist_document_pgvector(self, title: str, filename: str, category: str, loan_type: Optional[str],
                                  version: str, uploaded_by: str, chunks_data: List[Dict[str, Any]]) -> Optional[int]:
        """Persists ingested policy document and chunk embeddings to PostgreSQL (pgvector when available)."""
        if not self.use_postgres or not self.SessionLocal:
            return None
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
                    embedding_vector=vec if hasattr(PolicyChunkModel, "embedding_vector") else None,
                )
                db.add(chunk)
            db.commit()
            return doc.id
        except Exception as e:
            db.rollback()
            logger.warning(f"PostgreSQL pgvector persistence skipped: {e}")
            return None
        finally:
            db.close()

    def similarity_search_pgvector(self, query_vector: List[float], top_k: int = 3,
                                   category: Optional[str] = None, loan_type: Optional[str] = None) -> Optional[List[Dict[str, Any]]]:
        """Executes cosine similarity search using pgvector <=> operator when PostgreSQL + pgvector is active."""
        if not self.use_postgres or not self.SessionLocal:
            return None
        from models import HAS_PGVECTOR
        if not HAS_PGVECTOR:
            return None
        db = self.SessionLocal()
        try:
            q = db.query(PolicyChunkModel, PolicyDocumentModel).join(
                PolicyDocumentModel, PolicyChunkModel.document_id == PolicyDocumentModel.id
            ).filter(PolicyChunkModel.is_active == True, PolicyDocumentModel.is_active == True)
            if category:
                q = q.filter(PolicyChunkModel.category == category)
            if loan_type:
                q = q.filter(PolicyChunkModel.loan_type == loan_type)
            distance_expr = PolicyChunkModel.embedding_vector.cosine_distance(query_vector)
            rows = q.order_by(distance_expr.asc()).limit(top_k).all()
            if not rows:
                return None
            results = []
            for ch, doc in rows:
                score = embedding_engine.cosine_similarity(query_vector, list(ch.embedding_vector)) if ch.embedding_vector is not None else 0.0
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
                    "similarity_score": round(score, 4),
                })
            return results
        except Exception as e:
            logger.debug(f"pgvector search fallback to in-memory: {e}")
            return None
        finally:
            db.close()

    def load_all_to_memory(self, store: InMemoryVectorStore) -> int:
        """Hydrates InMemoryVectorStore from PostgreSQL on startup so Admin policies persist across restarts."""
        if not self.use_postgres or not self.SessionLocal:
            return 0
        db = self.SessionLocal()
        try:
            docs = db.query(PolicyDocumentModel).order_by(PolicyDocumentModel.id.asc()).all()
            if not docs:
                return 0
            count = 0
            for d in docs:
                if d.id in store.documents:
                    continue
                chunks = (
                    db.query(PolicyChunkModel)
                    .filter(PolicyChunkModel.document_id == d.id)
                    .order_by(PolicyChunkModel.chunk_index.asc())
                    .all()
                )
                chunks_data = []
                for c in chunks:
                    vec = []
                    if hasattr(c, "embedding_vector") and c.embedding_vector is not None:
                        vec = list(c.embedding_vector)
                    elif c.embedding_json:
                        vec = json.loads(c.embedding_json)
                    chunks_data.append({
                        "chunk_index": c.chunk_index,
                        "page_number": c.page_number,
                        "content": c.content,
                        "embedding": vec,
                    })
                rec = store.add_document(
                    title=d.title,
                    filename=d.filename,
                    category=d.category,
                    loan_type=d.loan_type,
                    version=d.version,
                    uploaded_by=d.uploaded_by,
                    chunks_data=chunks_data,
                    doc_id=d.id,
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

    def delete_document_pgvector(self, doc_id: int) -> None:
        if not self.use_postgres or not self.SessionLocal:
            return
        db = self.SessionLocal()
        try:
            doc = db.query(PolicyDocumentModel).filter(PolicyDocumentModel.id == doc_id).first()
            if doc:
                db.delete(doc)
                db.commit()
        except Exception as e:
            db.rollback()
            logger.warning(f"Failed deleting policy in PostgreSQL: {e}")
        finally:
            db.close()

    def delete_all_documents_pgvector(self) -> None:
        if not self.use_postgres or not self.SessionLocal:
            return
        db = self.SessionLocal()
        try:
            db.query(PolicyChunkModel).delete()
            db.query(PolicyDocumentModel).delete()
            db.commit()
        except Exception as e:
            db.rollback()
            logger.warning(f"Failed clearing policies in PostgreSQL: {e}")
        finally:
            db.close()

db_manager = DatabaseManager()
