import os
from fastapi import APIRouter, HTTPException
from typing import List, Dict, Any
from database.db import file_db
from services.upload_service import upload_service
from config.config import settings
from parsers import parse_document

router = APIRouter()

@router.get("/api/files")
async def list_files():
    return file_db.list_files()

@router.delete("/api/files/{file_id}")
async def delete_file(file_id: str):
    try:
        upload_service.delete_file(file_id)
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/api/files/{file_id}/pages")
async def get_file_pages(file_id: str):
    """
    Parses the file and returns page-by-page array of text
    to support the split-screen Document Viewer inside the frontend client.
    """
    found = [f for f in file_db.list_files() if f["id"] == file_id]
    if not found:
        raise HTTPException(status_code=404, detail="File metadata not found in database.")
        
    filename = found[0]["name"]
    file_path = os.path.join(settings.UPLOADS_DIR, filename)
    
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Raw document file missing on disk.")
        
    try:
        raw_chunks = parse_document(file_path)
        # Group by page/slide index
        pages = []
        for c in raw_chunks:
            pages.append({
                "page": c["page"],
                "section": c["section"],
                "text": c["text"]
            })
        return pages
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse document text pages: {e}")
