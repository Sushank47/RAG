import docx
import logging
from typing import List

logger = logging.getLogger("docx_parser")

def extract_docx_text(file_path: str) -> List[str]:
    """Parses Word document paragraphs and tables into a list of page/section text strings."""
    sections = []
    try:
        doc = docx.Document(file_path)
        content = []
        
        # Read paragraphs
        for para in doc.paragraphs:
            if para.text.strip():
                content.append(para.text)
                
        # Read tables
        for table in doc.tables:
            for row in table.rows:
                row_text = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_text:
                    content.append(" | ".join(row_text))
                    
        # Group text into a single logical page block for DOCX files
        sections.append("\n".join(content))
    except Exception as e:
        logger.error(f"Error parsing Word document {file_path}: {e}")
        
    return sections
