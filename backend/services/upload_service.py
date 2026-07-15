import os
import uuid
import logging
from fastapi import UploadFile
from typing import List, Dict, Any
from config.config import settings
from parsers import parse_document
from rag.chunker import chunk_document_pages
from vector import vector_store
from database.db import file_db

logger = logging.getLogger("upload_service")

class UploadService:
    def __init__(self):
        self.upload_dir = settings.UPLOADS_DIR
        os.makedirs(self.upload_dir, exist_ok=True)
        os.makedirs(settings.DATASET_DIR, exist_ok=True)

    async def save_and_index_file(self, upload_file: UploadFile) -> Dict[str, Any]:
        """
        Saves uploaded file to disk, runs layout text extractor,
        chunks text, generates embeddings and saves to FAISS.
        """
        filename = upload_file.filename
        file_id = str(uuid.uuid4())
        file_path = os.path.join(self.upload_dir, filename)
        
        # Save file to uploads/
        with open(file_path, "wb") as f:
            f.write(await upload_file.read())
            
        logger.info(f"Saved uploaded file to: {file_path}")
        
        # Parse document
        raw_pages = parse_document(file_path)
        
        # Add source metadata to pages
        for page in raw_pages:
            page["metadata"] = {
                "source": filename,
                "page": page["page"],
                "section": page["section"]
            }
            
        pages_count = len(raw_pages) if raw_pages else 1
        
        # Segment into semantic chunks
        chunks = chunk_document_pages(raw_pages)
        
        # Delete old chunks if overwriting same file name
        vector_store.delete_document(filename)
        
        # Add embeddings to FAISS
        vector_store.add_documents(chunks)
        
        # Save registry record
        file_meta = {
            "id": file_id,
            "name": filename,
            "size": os.path.getsize(file_path),
            "type": os.path.splitext(filename)[1].replace(".", "").lower(),
            "pages": pages_count,
            "preview": chunks[0]["text"][:200] if chunks else "No text extracted.",
            "chunks_count": len(chunks),
            "source_type": "user" # Mark as user uploaded document
        }
        
        file_db.add_file(file_meta)
        return file_meta

    def index_dataset_directory(self):
        """
        Scans base dataset/ folder and indexes any new documents found into FAISS.
        Called on startup.
        """
        dataset_dir = settings.DATASET_DIR
        if not os.path.exists(dataset_dir):
            os.makedirs(dataset_dir, exist_ok=True)
            return

        files_in_dir = os.listdir(dataset_dir)
        logger.info(f"Scanning base dataset directory: {dataset_dir}. Found {len(files_in_dir)} files.")

        for filename in files_in_dir:
            file_path = os.path.join(dataset_dir, filename)
            if os.path.isdir(file_path) or filename.startswith("."):
                continue

            # Check if already registered in db
            existing = next((f for f in file_db.list_files() if f["name"] == filename), None)
            if existing:
                continue

            logger.info(f"Indexing base dataset file: {filename}")
            try:
                raw_pages = parse_document(file_path)
                for page in raw_pages:
                    page["metadata"] = {
                        "source": filename,
                        "page": page["page"],
                        "section": page["section"]
                    }
                    
                pages_count = len(raw_pages) if raw_pages else 1
                chunks = chunk_document_pages(raw_pages)
                
                # Index in FAISS
                vector_store.add_documents(chunks)
                
                # Add metadata registry entry
                file_meta = {
                    "id": f"dataset-{uuid.uuid4()}",
                    "name": filename,
                    "size": os.path.getsize(file_path),
                    "type": os.path.splitext(filename)[1].replace(".", "").lower(),
                    "pages": pages_count,
                    "preview": chunks[0]["text"][:200] if chunks else "No text extracted.",
                    "chunks_count": len(chunks),
                    "source_type": "dataset" # Mark as global system dataset
                }
                file_db.add_file(file_meta)
            except Exception as e:
                logger.error(f"Failed to auto-index dataset file {filename}: {e}")

    def delete_file(self, file_id: str):
        filename = file_db.delete_file(file_id)
        if filename:
            # Delete physical file from uploads/ or dataset/
            file_path = os.path.join(self.upload_dir, filename)
            if not os.path.exists(file_path):
                file_path = os.path.join(settings.DATASET_DIR, filename)
                
            if os.path.exists(file_path):
                os.remove(file_path)
                
            # Clear vectors
            vector_store.delete_document(filename)
            logger.info(f"Successfully deleted and clean re-indexed file: {filename}")

upload_service = UploadService()
