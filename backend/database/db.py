import os
import json
import logging
from typing import List, Dict, Any
from config.config import settings

logger = logging.getLogger("db")

class FileDatabase:
    def __init__(self):
        self.db_path = os.path.join(settings.VECTOR_DB_DIR, "files.json")
        os.makedirs(settings.VECTOR_DB_DIR, exist_ok=True)
        self.files = []
        self.load()

    def load(self):
        if os.path.exists(self.db_path):
            try:
                with open(self.db_path, "r", encoding="utf-8") as f:
                    self.files = json.load(f)
            except Exception as e:
                logger.error(f"Error loading files database: {e}")
                self.files = []
        else:
            self.files = []

    def save(self):
        try:
            with open(self.db_path, "w", encoding="utf-8") as f:
                json.dump(self.files, f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"Error saving files database: {e}")

    def list_files(self) -> List[Dict[str, Any]]:
        return self.files

    def add_file(self, file_meta: Dict[str, Any]):
        # Overwrite existing by name
        self.files = [f for f in self.files if f["name"] != file_meta["name"]]
        self.files.append(file_meta)
        self.save()

    def delete_file(self, file_id: str) -> str:
        filename = ""
        found = [f for f in self.files if f["id"] == file_id]
        if found:
            filename = found[0]["name"]
        self.files = [f for f in self.files if f["id"] != file_id]
        self.save()
        return filename

file_db = FileDatabase()
