from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status

from app.api.deps import get_current_user, require_hr
from app.models.support_request import SupportStatus
from app.models.user import User
from app.schemas.support import (
    SupportRequestCreate,
    SupportRequestOut,
    SupportRequestRespond,
)
from app.services.support_service import (
    create_support_request_for_user,
    list_all_support_requests,
    list_support_requests_for_user,
    respond_to_support_request,
    to_support_out,
)

router = APIRouter()
hr_router = APIRouter()


@router.post(
    "",
    response_model=SupportRequestOut,
    status_code=status.HTTP_201_CREATED,
    summary="Submit HR support request",
)
async def create_support_request(
    body: SupportRequestCreate,
    current_user: User = Depends(get_current_user),
):
    req = await create_support_request_for_user(current_user, body)
    return to_support_out(req)


@router.get("", response_model=List[SupportRequestOut], summary="My support requests")
async def get_my_support_requests(current_user: User = Depends(get_current_user)):
    requests = await list_support_requests_for_user(current_user)
    return [to_support_out(r) for r in requests]


@hr_router.get(
    "/support-requests",
    response_model=List[SupportRequestOut],
    summary="List all support requests (HR/Admin)",
)
async def hr_list_support_requests(
    status_filter: Optional[SupportStatus] = Query(None, alias="status"),
    current_user: User = Depends(require_hr),
):
    requests = await list_all_support_requests(status_filter=status_filter)
    return [to_support_out(r) for r in requests]


@hr_router.patch(
    "/support-requests/{request_id}",
    response_model=SupportRequestOut,
    summary="Respond to support request (HR/Admin)",
)
async def hr_respond_support_request(
    request_id: str,
    body: SupportRequestRespond,
    current_user: User = Depends(require_hr),
):
    req = await respond_to_support_request(request_id, body, responder=current_user)
    return to_support_out(req)
