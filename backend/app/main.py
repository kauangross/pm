from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

STATIC_DIR = Path(__file__).parent.parent / "static"

app = FastAPI()


@app.get("/api/health")
def health():
    return {"status": "ok"}


# The frontend export is copied into STATIC_DIR in the Docker image only
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True, check_dir=False), name="static")
