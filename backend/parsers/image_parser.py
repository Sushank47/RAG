import logging
from PIL import Image
from typing import List

try:
    import pytesseract
except ImportError:
    pytesseract = None

logger = logging.getLogger("image_parser")

def extract_image_text(file_path: str) -> List[str]:
    """Runs pytesseract OCR to extract text from an image."""
    sections = []
    
    if not pytesseract:
        logger.warning("pytesseract package is not installed. Skipping image parsing.")
        return ["OCR parser package pytesseract is missing on the server."]

    try:
        img = Image.open(file_path)
        ocr_text = pytesseract.image_to_string(img)
        sections.append(ocr_text)
    except Exception as e:
        logger.error(f"Error executing OCR on image {file_path}: {e}")
        
    return sections
