from fastapi import FastAPI

from app.routers.auth import router as auth_router


app = FastAPI(
    title="APEX VOTE API",
    description="Plateforme électorale numérique de l'IAI-Cameroun",
    version="1.0.0",
)

app.include_router(auth_router)


@app.get("/")
async def root():
    return {
        "message": "APEX VOTE API opérationnelle",
        "version": "1.0.0",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}
