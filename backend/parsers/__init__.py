import os
from typing import List, Dict, Any
from parsers.pdf_parser import extract_pdf_pages
from parsers.docx_parser import extract_docx_text
from parsers.pptx_parser import extract_pptx_slides
from parsers.excel_parser import extract_spreadsheet_text
from parsers.image_parser import extract_image_text
from parsers.text_parser import extract_text_file

def parse_document(file_path: str) -> List[Dict[str, Any]]:
    """
    Parses any supported file path. 
    Returns a list of page/section chunks containing:
    [
        {"text": "Extracted text context...", "page": 1, "section": "Page 1"}
    ]
    """
    ext = os.path.splitext(file_path)[1].lower()
    chunks = []
    
    if ext == ".pdf":
        pages = extract_pdf_pages(file_path)
        for idx, text in enumerate(pages):
            if text.strip():
                chunks.append({
                    "text": text.strip(),
                    "page": idx + 1,
                    "section": f"Page {idx + 1}"
                })
    elif ext in [".docx", ".doc"]:
        sections = extract_docx_text(file_path)
        for idx, text in enumerate(sections):
            if text.strip():
                chunks.append({
                    "text": text.strip(),
                    "page": 1,
                    "section": f"Section {idx + 1}"
                })
    elif ext in [".pptx", ".ppt"]:
        slides = extract_pptx_slides(file_path)
        for idx, text in enumerate(slides):
            if text.strip():
                chunks.append({
                    "text": text.strip(),
                    "page": idx + 1,
                    "section": f"Slide {idx + 1}"
                })
    elif ext in [".xlsx", ".xls", ".csv"]:
        sheets = extract_spreadsheet_text(file_path)
        for idx, text in enumerate(sheets):
            if text.strip():
                chunks.append({
                    "text": text.strip(),
                    "page": idx + 1,
                    "section": f"Sheet {idx + 1}"
                })
    elif ext in [".png", ".jpg", ".jpeg", ".webp", ".bmp"]:
        images = extract_image_text(file_path)
        for idx, text in enumerate(images):
            if text.strip():
                chunks.append({
                    "text": text.strip(),
                    "page": 1,
                    "section": "OCR Content"
                })
    elif ext in [".txt", ".md", ".markdown", ".html", ".htm"]:
        texts = extract_text_file(file_path)
        for idx, text in enumerate(texts):
            if text.strip():
                chunks.append({
                    "text": text.strip(),
                    "page": 1,
                    "section": "Document Content"
                })
                
    return chunks
