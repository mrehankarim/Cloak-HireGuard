from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.mongodb import connect_db, disconnect_db
from app.db.qdrant import connect_qdrant, disconnect_qdrant


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()
    try:
        connect_qdrant()
    except Exception as exc:
        print(f"[Qdrant] Startup warning: {exc}")
    yield
    disconnect_qdrant()
    await disconnect_db()


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description="Security-Enforced Agentic HR Management System",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://192.168.18.13:3000",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["Health"])
    async def health():
        return {"status": "ok", "app": settings.APP_NAME}

    from app.api.routes import (
        admin,
        auth,
        chat,
        documents,
        employees,
        leave,
        support,
    )

    app.include_router(auth.router, prefix="/auth", tags=["Auth"])
    app.include_router(employees.router, prefix="/employees", tags=["Employees"])
    app.include_router(leave.router, prefix="/leave", tags=["Leave"])
    app.include_router(leave.hr_router, prefix="/hr", tags=["HR Operations"])
    app.include_router(documents.router, prefix="/documents", tags=["Documents"])
    app.include_router(chat.router, prefix="/chat", tags=["AI Assistant"])
    app.include_router(support.router, prefix="/support-requests", tags=["Support Requests"])
    app.include_router(support.hr_router, prefix="/hr", tags=["HR Operations"])
    app.include_router(admin.router, prefix="/admin", tags=["Admin"])

    return app


app = create_app()
