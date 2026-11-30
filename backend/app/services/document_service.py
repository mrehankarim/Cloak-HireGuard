import os
import re
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import HTTPException, UploadFile, status
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader
from qdrant_client.http import models as qmodels

from app.core.config import settings
from app.db.qdrant import (
    delete_document_chunks,
    set_document_active_status,
    upsert_document_chunks,
)
from app.models.audit_log import AuditDecision
from app.models.document import Document, ProcessingStatus
from app.models.user import User, UserRole
from app.schemas.document import DocumentOut
from app.services.audit_service import record_audit_event
from app.services.embedding_service import embed_texts

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def to_document_out(doc: Document) -> DocumentOut:
    return DocumentOut(
        id=str(doc.id),
        filename=doc.filename,
        title=doc.title,
        category=doc.category,
        allowed_roles=doc.allowed_roles,
        uploaded_by=doc.uploaded_by,
        uploaded_at=doc.uploaded_at,
        processing_status=doc.processing_status,
        is_active=doc.is_active,
        chunk_count=doc.chunk_count,
        error_message=doc.error_message,
    )


def parse_allowed_roles(raw_roles: Optional[str]) -> List[UserRole]:
    if not raw_roles or not raw_roles.strip():
        return [UserRole.EMPLOYEE, UserRole.HR, UserRole.ADMIN]
    roles: List[UserRole] = []
    for part in raw_roles.split(","):
        cleaned = part.strip().upper()
        if not cleaned:
            continue
        try:
            role = UserRole(cleaned)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid role '{cleaned}'. Allowed: EMPLOYEE, HR, ADMIN",
            )
        if role not in roles:
            roles.append(role)
    if not roles:
        return [UserRole.EMPLOYEE, UserRole.HR, UserRole.ADMIN]
    return roles


async def save_uploaded_pdf(
    file: UploadFile,
    title: str,
    category: str,
    allowed_roles: List[UserRole],
    uploader: User,
) -> Document:
    filename = file.filename or "policy.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are supported",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded PDF file is empty",
        )

    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = _SAFE_FILENAME_RE.sub("_", Path(filename).name)
    stored_name = f"{uuid.uuid4().hex}_{safe_name}"
    file_path = upload_dir / stored_name
    file_path.write_bytes(content)

    doc = Document(
        filename=filename,
        title=title.strip() or filename,
        category=category.strip() or "General",
        allowed_roles=allowed_roles,
        uploaded_by=str(uploader.id),
        processing_status=ProcessingStatus.PENDING,
        is_active=True,
        file_path=str(file_path),
    )
    await doc.insert()

    await record_audit_event(
        user_id=str(uploader.id),
        user_role=uploader.role,
        action="document.upload",
        tool_name="documents.upload",
        resource_id=str(doc.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Uploaded '{doc.title}' ({doc.category}) for roles {[r.value for r in allowed_roles]}",
    )
    return doc


def extract_and_chunk_pdf(
    file_path: str,
    *,
    document_id: str,
    document_name: str,
    category: str,
    allowed_roles: List[UserRole],
    is_active: bool = True,
    chunk_size: int = 800,
    chunk_overlap: int = 100,
) -> List[dict]:
    reader = PdfReader(file_path)
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )

    chunks: List[dict] = []
    role_values = [r.value for r in allowed_roles]

    for page_idx, page in enumerate(reader.pages, start=1):
        raw_text = page.extract_text() or ""
        text = re.sub(r"\s+", " ", raw_text).strip()
        if not text:
            continue
        split_texts = splitter.split_text(text)
        for chunk_text in split_texts:
            cleaned = chunk_text.strip()
            if len(cleaned) < 25:
                continue
            chunk_id = str(uuid.uuid4())
            chunks.append(
                {
                    "chunk_id": chunk_id,
                    "document_id": document_id,
                    "document_name": document_name,
                    "extracted_text": cleaned,
                    "page_number": page_idx,
                    "allowed_roles": role_values,
                    "document_category": category,
                    "is_active": is_active,
                }
            )
    return chunks


async def process_document_ingestion(document_id: str) -> None:
    doc = await Document.get(document_id)
    if not doc:
        return

    doc.processing_status = ProcessingStatus.PROCESSING
    doc.error_message = None
    await doc.save()

    try:
        if not doc.file_path or not os.path.exists(doc.file_path):
            raise FileNotFoundError(f"Source file missing: {doc.file_path}")

        chunks = extract_and_chunk_pdf(
            doc.file_path,
            document_id=str(doc.id),
            document_name=doc.title,
            category=doc.category,
            allowed_roles=doc.allowed_roles,
            is_active=doc.is_active,
        )

        if not chunks:
            raise ValueError("No extractable text found in PDF document")

        vectors = embed_texts([c["extracted_text"] for c in chunks])
        points = [
            qmodels.PointStruct(
                id=chunk["chunk_id"],
                vector=vec,
                payload=chunk,
            )
            for chunk, vec in zip(chunks, vectors)
        ]

        delete_document_chunks(str(doc.id))
        upsert_document_chunks(points)

        doc.chunk_count = len(points)
        doc.processing_status = ProcessingStatus.COMPLETED
        await doc.save()
    except Exception as exc:
        doc.processing_status = ProcessingStatus.FAILED
        doc.error_message = str(exc)
        await doc.save()


async def list_documents_for_user(user: User) -> List[Document]:
    if user.role in (UserRole.HR, UserRole.ADMIN):
        return await Document.find_all().sort(-Document.uploaded_at).to_list()

    all_active = (
        await Document.find(Document.is_active == True)
        .sort(-Document.uploaded_at)
        .to_list()
    )
    return [doc for doc in all_active if user.role in doc.allowed_roles]


async def set_document_active(document_id: str, is_active: bool, actor: User) -> Document:
    try:
        doc = await Document.get(document_id)
    except Exception:
        doc = None
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    doc.is_active = is_active
    await doc.save()
    set_document_active_status(str(doc.id), is_active)

    action_name = "document.activate" if is_active else "document.deactivate"
    await record_audit_event(
        user_id=str(actor.id),
        user_role=actor.role,
        action=action_name,
        tool_name=action_name,
        resource_id=str(doc.id),
        decision=AuditDecision.ALLOWED,
        reason=f"Document '{doc.title}' marked {'active' if is_active else 'inactive'}",
    )
    return doc


async def delete_document_record(document_id: str, actor: User) -> None:
    try:
        doc = await Document.get(document_id)
    except Exception:
        doc = None
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    delete_document_chunks(str(doc.id))
    if doc.file_path and os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except OSError:
            pass

    title = doc.title
    await doc.delete()

    await record_audit_event(
        user_id=str(actor.id),
        user_role=actor.role,
        action="document.delete",
        tool_name="documents.delete",
        resource_id=document_id,
        decision=AuditDecision.ALLOWED,
        reason=f"Deleted document '{title}' and its Qdrant embeddings",
    )
