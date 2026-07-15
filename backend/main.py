import os
import sys
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Ensure backend directory is in path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from api.health import router as health_router
from api.files import router as files_router
from api.chat import router as chat_router
from api.upload import router as upload_router

# Setup logger configuration
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("main")

app = FastAPI(
    title="Grounded AI Document Analysis Platform",
    description="ChatGPT-Style multi-file chat analysis client with citations and vector embeddings.",
    version="2.0.0"
)

# CORS Policy configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inclusions of REST Routers
app.include_router(health_router)
app.include_router(files_router)
app.include_router(chat_router)
app.include_router(upload_router)

@app.on_event("startup")
async def startup_event():
    logger.info("FastAPI Server startup: Scanning and indexing base dataset folder...")
    try:
        from services.upload_service import upload_service
        upload_service.index_dataset_directory()
        logger.info("Base dataset folder successfully scanned and indexed.")
    except Exception as e:
        logger.error(f"Startup dataset auto-indexing failed: {e}")

if __name__ == "__main__":
    import uvicorn
    logger.info("Launching FastAPI Document Chat Engine on http://localhost:8000")
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
