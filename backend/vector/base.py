from abc import ABC, abstractmethod
from typing import List, Dict, Any

class VectorStore(ABC):
    """
    Abstract Vector Store interface to allow seamless swapping between FAISS,
    ChromaDB, Pinecone, or Qdrant databases.
    """
    
    @abstractmethod
    def add_documents(self, chunks: List[Dict[str, Any]]):
        """Ingests chunks and adds their embeddings representation to the store."""
        pass

    @abstractmethod
    def search(self, query: str, k: int = 5) -> List[Dict[str, Any]]:
        """Executes similarity query matching and returns the top-K chunks."""
        pass

    @abstractmethod
    def delete_document(self, filename: str):
        """Cleans out all stored vectors and metadata linked to the document."""
        pass
