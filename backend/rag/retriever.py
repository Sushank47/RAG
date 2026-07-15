import logging
from typing import List, Dict, Any
from vector import vector_store

logger = logging.getLogger("retriever")

def retrieve_grounded_context(query: str, k: int = 6, file_names: List[str] = None) -> List[Dict[str, Any]]:
    """
    Retrieves chunks from FAISS vector store, filters by active file names, deduplicates, and ranks them.
    """
    # Use larger retrieval K if filtering by specific files to ensure matches are found
    search_k = k * 10 if file_names else k * 2
    raw_results = vector_store.search(query, k=search_k)
    if not raw_results:
        return []

    # Filter by specific filenames if requested
    if file_names:
        file_names_set = {f.lower().strip() for f in file_names}
        raw_results = [
            c for c in raw_results 
            if c.get("metadata", {}).get("source", "").lower().strip() in file_names_set
        ]

    seen_texts = set()
    deduped = []
    
    for chunk in raw_results:
        text_id = chunk["text"].strip().lower()
        if text_id not in seen_texts:
            seen_texts.add(text_id)
            deduped.append(chunk)

    # Sort by FAISS L2 score (lower is closer/better)
    deduped.sort(key=lambda x: x.get("score", 0))
    
    return deduped[:k]
