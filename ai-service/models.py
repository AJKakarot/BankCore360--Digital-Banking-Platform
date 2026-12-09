"""
SQLAlchemy models for BankCore360 AI Policy Knowledge Base.
Stores policy documents, chunk text, and portable JSON embeddings in PostgreSQL.
"""

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class PolicyStoreStateModel(Base):
    __tablename__ = "policy_store_state"

    key = Column(String(64), primary_key=True)
    value = Column(String(255), nullable=False)


class PolicyDocumentModel(Base):
    __tablename__ = "policy_documents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    filename = Column(String(255), nullable=False)
    category = Column(String(100), nullable=False, index=True)
    loan_type = Column(String(50), nullable=True, index=True)
    version = Column(String(20), nullable=False, default="1.0")
    is_active = Column(Boolean, nullable=False, default=True, index=True)
    ingestion_status = Column(String(20), nullable=False, default="INDEXED")
    chunk_count = Column(Integer, nullable=False, default=0)
    uploaded_by = Column(String(100), nullable=False, default="ADMIN")
    uploaded_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, nullable=True, onupdate=lambda: datetime.now(timezone.utc))

    chunks = relationship("PolicyChunkModel", back_populates="document", cascade="all, delete-orphan")


class PolicyChunkModel(Base):
    __tablename__ = "policy_chunks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    document_id = Column(Integer, ForeignKey("policy_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    page_number = Column(Integer, nullable=False, default=1)
    content = Column(Text, nullable=False)
    category = Column(String(100), nullable=False, index=True)
    loan_type = Column(String(50), nullable=True, index=True)
    version = Column(String(20), nullable=False, default="1.0")
    is_active = Column(Boolean, nullable=False, default=True, index=True)
    embedding_json = Column(Text, nullable=True)

    document = relationship("PolicyDocumentModel", back_populates="chunks")
