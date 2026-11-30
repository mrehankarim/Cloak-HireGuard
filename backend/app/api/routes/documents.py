from typing import List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, UploadFile, status

from app.api.deps import get_current_user, require_hr
from app.models.document import Document
from app.models.user import User
from app.schemas.document import DocumentOut
from app.services.document_service import (
    delete_document_record,
    list_documents_for_user,
    parse_allowed_roles,
    process_document_ingestion,
    save_uploaded_pdf,
    set_document_active,
    to_document_out,
)

router = APIRouter()


@router.post(
    "/upload",
    response_model=DocumentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload HR policy PDF (HR/Admin)",
)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str = Form(...),
    category: str = Form("General"),
    allowed_roles: Optional[str] = Form("EMPLOYEE,HR,ADMIN"),
    async_processing: bool = Query(
        True,
        description="Process extraction & Qdrant indexing asynchronously in background",
    ),
    current_user: User = Depends(require_hr),
):
    roles = parse_allowed_roles(allowed_roles)
    doc = await save_uploaded_pdf(
        file=file,
        title=title,
        category=category,
        allowed_roles=roles,
        uploader=current_user,
    )

    if async_processing:
        background_tasks.add_task(process_document_ingestion, str(doc.id))
    else:
        await process_document_ingestion(str(doc.id))
        doc = await Document.get(doc.id)

    return to_document_out(doc)


@router.get("", response_model=List[DocumentOut], summary="List authorized documents")
async def list_documents(current_user: User = Depends(get_current_user)):
    docs = await list_documents_for_user(current_user)
    return [to_document_out(d) for d in docs]


@router.patch(
    "/{document_id}/deactivate",
    response_model=DocumentOut,
    summary="Deactivate document (HR/Admin)",
)
async def deactivate_document(
    document_id: str,
    current_user: User = Depends(require_hr),
):
    doc = await set_document_active(document_id, is_active=False, actor=current_user)
    return to_document_out(doc)


@router.patch(
    "/{document_id}/activate",
    response_model=DocumentOut,
    summary="Activate document (HR/Admin)",
)
async def activate_document(
    document_id: str,
    current_user: User = Depends(require_hr),
):
    doc = await set_document_active(document_id, is_active=True, actor=current_user)
    return to_document_out(doc)


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete document & Qdrant embeddings (HR/Admin)",
)
async def delete_document(
    document_id: str,
    current_user: User = Depends(require_hr),
):
    await delete_document_record(document_id, actor=current_user)
    return None
