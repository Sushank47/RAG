from fastapi import APIRouter, File, UploadFile, HTTPException
from typing import List
from services.upload_service import upload_service

router = APIRouter()

@router.post("/api/upload")
async def upload_files_endpoint(files: List[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No files selected for upload.")
        
    results = []
    for file in files:
        try:
            meta = await upload_service.save_and_index_file(file)
            results.append(meta)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to index {file.filename}: {e}")
            
    return results
