from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import get_current_user
from app.core.security import hash_password, verify_password, create_access_token
from app.models.audit_log import AuditLog, AuditDecision
from app.models.user import User, UserRole
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter()


async def _log(user: User, tool: str, decision: AuditDecision, reason: str = "") -> None:
    await AuditLog(
        user_id=str(user.id),
        user_role=user.role,
        tool_name=tool,
        decision=decision,
        reason=reason,
        timestamp=datetime.utcnow(),
    ).insert()


async def _authenticate(email: str, password: str) -> User:
    normalized_email = email.strip().lower()
    user = await User.find_one(User.email == normalized_email)

    if not user or not verify_password(password, user.password_hash):
        if user:
            await _log(user, "auth.login", AuditDecision.DENIED, "Invalid password")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        await _log(user, "auth.login", AuditDecision.DENIED, "Account deactivated")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated",
        )
    return user


def _user_out(user: User) -> UserOut:
    return UserOut(
        id=str(user.id),
        name=user.name,
        email=user.email,
        role=user.role,
        is_active=user.is_active,
    )


@router.post(
    "/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register (Disabled — Admin provisioned)",
)
async def register(body: RegisterRequest):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Self-registration is disabled. Accounts are provisioned by the System Administrator.",
    )


@router.post("/login", response_model=TokenResponse, summary="Login (JSON)")
async def login(body: LoginRequest):
    user = await _authenticate(body.email, body.password)
    token = create_access_token(subject=str(user.id), role=user.role)
    await _log(user, "auth.login", AuditDecision.ALLOWED)
    return TokenResponse(access_token=token)


@router.post("/token", response_model=TokenResponse, summary="Login (Swagger UI)")
async def login_form(form: OAuth2PasswordRequestForm = Depends()):
    user = await _authenticate(form.username, form.password)
    token = create_access_token(subject=str(user.id), role=user.role)
    await _log(user, "auth.login", AuditDecision.ALLOWED, "via Swagger UI")
    return TokenResponse(access_token=token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Logout")
async def logout(current_user: User = Depends(get_current_user)):
    await _log(current_user, "auth.logout", AuditDecision.ALLOWED)
    return None


@router.get("/me", response_model=UserOut, summary="Current user profile")
async def me(current_user: User = Depends(get_current_user)):
    return _user_out(current_user)


@router.patch("/me/password", status_code=status.HTTP_204_NO_CONTENT, summary="Change password")
async def change_password(
    body: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
):
    if not verify_password(body.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    if body.current_password == body.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must differ from current password",
        )
    current_user.password_hash = hash_password(body.new_password)
    await current_user.save()
    await _log(current_user, "auth.change_password", AuditDecision.ALLOWED)
    return None
