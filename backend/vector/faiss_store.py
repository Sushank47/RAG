import os
import json
import logging
import numpy as np
import faiss
from openai import AzureOpenAI
from config.config import settings
from vector.base import VectorStore

logger = logging.getLogger("faiss_store")

class FaissStore(VectorStore):
    def __init__(self):
        self.db_dir = settings.VECTOR_DB_DIR
        self.index_path = os.path.join(self.db_dir, "index.faiss")
        self.metadata_path = os.path.join(self.db_dir, "metadata.json")
        
        os.makedirs(self.db_dir, exist_ok=True)
        
        self.index = None
        self.metadata = []
        self.dimension = None
        self.local_model = None

        # Initialize Azure OpenAI Embeddings Client
        self.client = None
        if settings.AZURE_OPENAI_API_KEY and settings.AZURE_OPENAI_ENDPOINT:
            try:
                self.client = AzureOpenAI(
                    api_key=settings.AZURE_OPENAI_API_KEY,
                    azure_endpoint=settings.AZURE_OPENAI_ENDPOINT,
                    api_version=settings.AZURE_OPENAI_API_VERSION
                )
                logger.info("Azure OpenAI Embeddings Client initialized in FaissStore.")
            except Exception as e:
                logger.warning(f"Failed to initialize Azure OpenAI Embeddings Client: {e}")

        # Load existing index
        self.load()

    def _get_local_model(self):
        if self.local_model is None:
            logger.info("Loading local SentenceTransformer model...")
            from sentence_transformers import SentenceTransformer
            self.local_model = SentenceTransformer("all-MiniLM-L6-v2")
        return self.local_model

    def get_embedding(self, text: str) -> np.ndarray:
        if self.client:
            try:
                response = self.client.embeddings.create(
                    input=[text],
                    model=settings.AZURE_OPENAI_EMBEDDING_MODEL
                )
                vector = response.data[0].embedding
                return np.array(vector, dtype=np.float32)
            except Exception as e:
                logger.warning(f"Azure OpenAI Embeddings failed ({e}). Falling back to SentenceTransformer.")
                
        # Local SentenceTransformer fallback
        model = self._get_local_model()
        vector = model.encode(text)
        return np.array(vector, dtype=np.float32)

    def add_documents(self, chunks: list):
        if not chunks:
            return
            
        logger.info(f"Adding {len(chunks)} chunks to FAISS index.")
        embeddings_list = []
        
        for chunk in chunks:
            vector = self.get_embedding(chunk["text"])
            embeddings_list.append(vector)
            
        embeddings = np.vstack(embeddings_list).astype(np.float32)
        
        if self.index is None:
            self.dimension = embeddings.shape[1]
            self.index = faiss.IndexFlatL2(self.dimension)
            logger.info(f"Initialized FlatL2 index with dimension {self.dimension}")
            
        self.index.add(embeddings)
        self.metadata.extend(chunks)
        self.save()

    def search(self, query: str, k: int = 5) -> list:
        if self.index is None or len(self.metadata) == 0:
            return []
            
        query_vector = self.get_embedding(query).reshape(1, -1)
        distances, indices = self.index.search(query_vector, min(k, len(self.metadata)))
        
        results = []
        for dist, idx in zip(distances[0], indices[0]):
            if idx != -1 and idx < len(self.metadata):
                chunk = self.metadata[idx].copy()
                chunk["score"] = float(dist)
                results.append(chunk)
                
        return results

    def delete_document(self, filename: str):
        logger.info(f"Deleting FAISS index chunks for source: {filename}")
        remaining = [c for c in self.metadata if c["metadata"]["source"] != filename]
        
        if len(remaining) == len(self.metadata):
            return
            
        self.index = None
        self.metadata = []
        self.dimension = None
        
        if remaining:
            self.add_documents(remaining)
        else:
            self.save()
            logger.info("Index reset to empty state.")

    def load(self):
        if os.path.exists(self.index_path) and os.path.exists(self.metadata_path):
            try:
                self.index = faiss.read_index(self.index_path)
                with open(self.metadata_path, "r", encoding="utf-8") as f:
                    self.metadata = json.load(f)
                self.dimension = self.index.d
                logger.info(f"Loaded existing index with {len(self.metadata)} chunks.")
            except Exception as e:
                logger.error(f"Failed to read index: {e}. Reinitializing.")
                self.index = None
                self.metadata = []
        else:
            logger.info("No index files found. Initializing empty FAISS store.")

    def save(self):
        if self.index is not None:
            faiss.write_index(self.index, self.index_path)
        elif os.path.exists(self.index_path):
            os.remove(self.index_path)
            
        with open(self.metadata_path, "w", encoding="utf-8") as f:
            json.dump(self.metadata, f, indent=2, ensure_ascii=False)
        logger.info("Saved index and metadata locally.")
faiss_store = FaissStore()
