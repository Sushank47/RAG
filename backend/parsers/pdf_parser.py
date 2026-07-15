import os
import fitz  # PyMuPDF
import logging
from typing import List, Dict, Any
from PIL import Image
import io

try:
    import pytesseract
except ImportError:
    pytesseract = None

logger = logging.getLogger("pdf_parser")

def extract_pdf_pages(file_path: str) -> List[str]:
    """Extracts raw text page-by-page from PDF. Returns a list of text page strings."""
    pages_text = []
    filename = os.path.basename(file_path)
    
    try:
        doc = fitz.open(file_path)
        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            text = page.get_text()
            
            # OCR check if empty
            if not text.strip():
                try:
                    pix = page.get_pixmap()
                    img_data = pix.tobytes("png")
                    img = Image.open(io.BytesIO(img_data))
                    if pytesseract:
                        text = pytesseract.image_to_string(img)
                except Exception as ocr_err:
                    logger.warning(f"OCR failed for page {page_num + 1} of PDF {filename}: {ocr_err}")
            
            pages_text.append(text)
    except Exception as e:
        logger.error(f"Error parsing PDF {file_path}: {e}")
        
    return pages_text
