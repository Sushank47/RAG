import os
import json
import logging
import numpy as np
import faiss
from typing import List, Dict, Any, Tuple
from openai import AzureOpenAI

logger = logging.getLogger("vector_store")

class VectorStore:
    def __init__(self, db_dir: str = "vector_db"):
        self.db_dir = db_dir
        self.index_path = os.path.join(self.db_dir, "index.faiss")
        self.metadata_path = os.path.join(self.db_dir, "metadata.json")
        
        # Ensure directories exist
        os.makedirs(self.db_dir, exist_ok=True)
        
        # Load environment variables for Azure OpenAI Embeddings
        self.api_key = os.getenv("AZURE_OPENAI_API_KEY")
        self.endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
        self.api_version = os.getenv("AZURE_OPENAI_API_VERSION", "2024-12-01-preview")
        self.embedding_deployment = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
        
        self.client = None
        self._local_model = None
        
        # Try initializing Azure OpenAI Client
        if self.api_key and self.endpoint:
            try:
                # Clean endpoint
                cleaned_endpoint = self.endpoint.strip().rstrip("/")
                self.client = AzureOpenAI(
                    api_key=self.api_key,
                    api_version=self.api_version,
                    azure_endpoint=cleaned_endpoint
                )
                logger.info("Azure OpenAI Client initialized for embeddings.")
            except Exception as e:
                logger.warning(f"Failed to initialize Azure OpenAI Client for embeddings: {e}. Fallback to local sentence-transformers will be used.")
        
        # In-memory stores
        self.index = None
        self.metadata = []  # List of dicts matching FAISS indices
        self.dimension = None
        
        # Load existing index if it exists
        self.load()

    def _get_local_model(self):
        """Lazy load local sentence-transformer model to avoid startup delays when not needed."""
        if self._local_model is None:
            try:
                from sentence_transformers import SentenceTransformer
                logger.info("Loading local sentence-transformers model 'all-MiniLM-L6-v2'...")
                self._local_model = SentenceTransformer("all-MiniLM-L6-v2")
                logger.info("Local sentence-transformers model loaded successfully.")
            except Exception as e:
                logger.error(f"Failed to load sentence-transformers model: {e}")
                raise e
        return self._local_model

    def get_embedding(self, text: str) -> np.ndarray:
        """Generates an embedding vector using Azure OpenAI or local SentenceTransformer fallback."""
        if self.client:
            try:
                response = self.client.embeddings.create(
                    input=[text],
                    model=self.embedding_deployment
                )
                vector = response.data[0].embedding
                return np.array(vector, dtype=np.float32)
            except Exception as e:
                logger.warning(f"Azure OpenAI Embeddings failed: {e}. Falling back to local SentenceTransformer.")
                # Fall back to local model
                
        # Local model fallback
        model = self._get_local_model()
        vector = model.encode(text)
        return np.array(vector, dtype=np.float32)

    def get_embeddings_batch(self, texts: List[str]) -> np.ndarray:
        """Generates embeddings in batches for efficiency."""
        if not texts:
            return np.empty((0, 0), dtype=np.float32)
            
        if self.client:
            try:
                response = self.client.embeddings.create(
                    input=texts,
                    model=self.embedding_deployment
                )
                vectors = [item.embedding for item in response.data]
                return np.array(vectors, dtype=np.float32)
            except Exception as e:
                logger.warning(f"Azure OpenAI Batch Embeddings failed: {e}. Falling back to local SentenceTransformer.")
                
        # Local model fallback
        model = self._get_local_model()
        vectors = model.encode(texts, show_progress_bar=False)
        return np.array(vectors, dtype=np.float32)

    def add_documents(self, chunks: List[Dict[str, Any]]):
        """Adds a list of document chunks to the FAISS index and saves to disk."""
        if not chunks:
            return
            
        texts = [chunk["text"] for chunk in chunks]
        embeddings = self.get_embeddings_batch(texts)
        
        if len(embeddings) == 0:
            logger.warning("No embeddings generated.")
            return
            
        vector_dim = embeddings.shape[1]
        
        # Initialize index if not exists or if dimension changes
        if self.index is None or self.dimension != vector_dim:
            self.dimension = vector_dim
            # L2 distance index
            self.index = faiss.IndexFlatL2(self.dimension)
            self.metadata = []
            logger.info(f"Initialized new FAISS L2 index with dimension {self.dimension}")
            
        # Add to index
        self.index.add(embeddings)
        
        # Append metadata
        for chunk in chunks:
            self.metadata.append(chunk)
            
        self.save()
        logger.info(f"Added {len(chunks)} chunks to vector index. Total chunks: {len(self.metadata)}")

    def delete_document(self, filename: str):
        """Removes all chunks associated with filename and rebuilds the FAISS index."""
        logger.info(f"Deleting document chunks for: {filename}")
        
        # Filter metadata
        remaining_chunks = [c for c in self.metadata if c["metadata"]["source"] != filename]
        
        if len(remaining_chunks) == len(self.metadata):
            logger.info(f"No chunks found for {filename}. No changes made.")
            return
            
        # Reset and rebuild
        self.index = None
        self.metadata = []
        self.dimension = None
        
        if remaining_chunks:
            self.add_documents(remaining_chunks)
        else:
            self.save() # Save empty state
            logger.info("Vector index is now empty.")

    def search(self, query: str, k: int = 5) -> List[Dict[str, Any]]:
        """Searches the index for the top K closest chunks to the query."""
        if self.index is None or len(self.metadata) == 0:
            logger.warning("Search called on an empty vector store index.")
            return []
            
        query_vector = self.get_embedding(query).reshape(1, -1)
        
        # Run search
        distances, indices = self.index.search(query_vector, min(k, len(self.metadata)))
        
        results = []
        for dist, idx in zip(distances[0], indices[0]):
            if idx != -1 and idx < len(self.metadata):
                chunk = self.metadata[idx].copy()
                chunk["score"] = float(dist)
                results.append(chunk)
                
        return results

    def save(self):
        """Saves FAISS index and metadata to file system."""
        try:
            if self.index is not None:
                faiss.write_index(self.index, self.index_path)
            elif os.path.exists(self.index_path):
                os.remove(self.index_path)
                
            with open(self.metadata_path, "w", encoding="utf-8") as f:
                json.dump(self.metadata, f, ensure_ascii=False, indent=2)
            logger.info("Successfully saved index and metadata to disk.")
        except Exception as e:
            logger.error(f"Failed to save vector store index: {e}")

    def load(self):
        """Loads FAISS index and metadata from file system."""
        try:
            if os.path.exists(self.metadata_path):
                with open(self.metadata_path, "r", encoding="utf-8") as f:
                    self.metadata = json.load(f)
                    
            if os.path.exists(self.index_path):
                self.index = faiss.read_index(self.index_path)
                self.dimension = self.index.d
                logger.info(f"Loaded existing FAISS index with dimension {self.dimension} containing {len(self.metadata)} chunks.")
            else:
                self.index = None
                self.dimension = None
                logger.info("No existing vector store index found. Starting fresh.")
        except Exception as e:
            logger.error(f"Failed to load vector store index: {e}. Starting fresh.")
            self.index = None
            self.metadata = []
            self.dimension = None
