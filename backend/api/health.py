import os
import json
import logging
from fastapi import APIRouter, BackgroundTasks
from vector import vector_store
from config.config import settings

router = APIRouter()
logger = logging.getLogger("api_model")
METRICS_PATH = "vector_db/model_metrics.json"

@router.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "azure_openai_configured": vector_store.client is not None,
        "vector_store_chunks": len(vector_store.metadata)
    }

@router.get("/api/model-metrics")
async def get_model_metrics():
    if os.path.exists(METRICS_PATH):
        try:
            with open(METRICS_PATH, "r") as f:
                return json.load(f)
        except Exception as e:
            return {"status": "error", "message": str(e)}
    return {"status": "not_trained"}

def bg_train_task():
    try:
        from train_model import train_and_evaluate
        logger.info("Background model training task started...")
        train_and_evaluate()
        logger.info("Background model training task completed.")
    except Exception as e:
        logger.error(f"Background model training failed: {e}")
        try:
            with open(METRICS_PATH, "w") as f:
                json.dump({"status": "error", "message": str(e)}, f)
        except Exception:
            pass

@router.post("/api/train-model")
async def trigger_model_training(background_tasks: BackgroundTasks):
    os.makedirs(os.path.dirname(METRICS_PATH), exist_ok=True)
    with open(METRICS_PATH, "w") as f:
        json.dump({"status": "training"}, f)
        
    background_tasks.add_task(bg_train_task)
    return {"status": "training", "message": "Model training triggered successfully."}

