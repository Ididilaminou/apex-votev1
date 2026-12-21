from fastapi import FastAPI

app = FastAPI(
    title="APEX VOTE API",
    description="Plateforme Ã©lectorale numÃ©rique de l'IAI-Cameroun",
    version="1.0.0"
)

@app.get("/")
def root():
    return {
        "message": "APEX VOTE API opÃ©rationnelle",
        "version": "1.0.0"
    }

@app.get("/health")
def health():
    return {"status": "ok"}
