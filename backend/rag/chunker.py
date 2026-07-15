import re
from typing import List, Dict, Any

def chunk_document_pages(pages_list: List[Dict[str, Any]], chunk_size: int = 800, chunk_overlap: int = 150) -> List[Dict[str, Any]]:
    """
    Splits page-based data into smaller semantic overlapping chunks.
    Preserves document structure metadata (source file, page, section/sheet).
    """
    final_chunks = []
    
    for page_data in pages_list:
        text = page_data["text"]
        meta = {
            "source": page_data["metadata"]["source"],
            "page": page_data["metadata"].get("page", 1),
            "section": page_data["metadata"].get("section", "Page")
        }
        
        # If the page text is small enough, add it directly as a single chunk
        if len(text) <= chunk_size:
            final_chunks.append({
                "text": text,
                "metadata": meta
            })
            continue
            
        # Layout splitting: divide by paragraph break or list indices
        paragraphs = re.split(r'\n\s*\n', text)
        current_chunk = ""
        
        for para in paragraphs:
            para = para.strip()
            if not para:
                continue
                
            # If paragraph fits, append it
            if len(current_chunk) + len(para) <= chunk_size:
                current_chunk += para + "\n\n"
            else:
                # Store existing chunk if populated
                if current_chunk:
                    final_chunks.append({
                        "text": current_chunk.strip(),
                        "metadata": meta
                    })
                
                # Handle large paragraphs by character splitting with overlap
                if len(para) > chunk_size:
                    start = 0
                    while start < len(para):
                        end = start + chunk_size
                        chunk_text = para[start:end]
                        final_chunks.append({
                            "text": chunk_text,
                            "metadata": meta
                        })
                        start += chunk_size - chunk_overlap
                    current_chunk = ""
                else:
                    # Current paragraph is new chunk starter
                    current_chunk = para + "\n\n"
                    
        # Clean remaining text buffer
        if current_chunk:
            final_chunks.append({
                "text": current_chunk.strip(),
                "metadata": meta
            })
            
    return final_chunks
