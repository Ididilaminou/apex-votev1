
from fastapi import FastAPI

from app.routers.auth import router as auth_router
from app.routers.students import router as students_router
from app.routers import committees, elections

from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.routers import candidates
from app.routers import vote
import asyncio
from contextlib import asynccontextmanager

from app.routers import results
from app.services.election import auto_close_loop
from app.routers import account, admin, audit, presence, students_import


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(auto_close_loop())
    yield
    task.cancel()

Path("/app/uploads").mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="APEX VOTE API",
    description="Plateforme électorale numérique de l'IAI-Cameroun",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.\d+\.\d+\.\d+):5173",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Importes", "X-Rejetes", "Content-Disposition"],
)

app.include_router(auth_router)
app.include_router(students_router)

app.include_router(committees.router)
app.include_router(elections.router)
app.include_router(candidates.router)
app.include_router(admin.router)
app.include_router(account.router)
app.include_router(audit.router)
app.include_router(students_import.router)
app.mount("/uploads", StaticFiles(directory="/app/uploads"), name="uploads")
app.include_router(vote.router)
app.include_router(presence.router)
app.include_router(results.router)

@app.get("/")
async def root():
    return {
        "message": "APEX VOTE API opérationnelle",
        "version": "1.0.0",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}
