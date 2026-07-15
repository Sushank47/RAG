import os
import re
import csv
import logging
from typing import List, Dict, Any
import fitz  # PyMuPDF
import docx
from pptx import Presentation
import pandas as pd
from PIL import Image

try:
    import pytesseract
except ImportError:
    pytesseract = None

logger = logging.getLogger("document_processor")

def clean_text(text: str) -> str:
    """Cleans up extra whitespace and characters from text."""
    if not text:
        return ""
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

def split_into_chunks(text: str, max_chunk_size: int = 800, overlap: int = 100) -> List[str]:
    """Splits a single text string into overlapping chunks."""
    if not text:
        return []
    
    # Clean text first
    text = clean_text(text)
    if len(text) <= max_chunk_size:
        return [text]
        
    chunks = []
    start = 0
    while start < len(text):
        end = start + max_chunk_size
        chunk = text[start:end]
        chunks.append(chunk)
        start += max_chunk_size - overlap
        
    return chunks

def extract_pdf(file_path: str) -> List[Dict[str, Any]]:
    """Extracts text page-by-page from a PDF."""
    chunks = []
    filename = os.path.basename(file_path)
    
    try:
        doc = fitz.open(file_path)
        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            text = page.get_text()
            cleaned = clean_text(text)
            if not cleaned:
                # If page is empty, it might be a scanned image
                # Let's perform OCR if pytesseract is available
                try:
                    pix = page.get_pixmap()
                    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                    if pytesseract:
                        ocr_text = pytesseract.image_to_string(img)
                        cleaned = clean_text(ocr_text)
                except Exception as ocr_err:
                    logger.warning(f"OCR failed for page {page_num + 1} of PDF {filename}: {ocr_err}")
            
            if cleaned:
                page_chunks = split_into_chunks(cleaned)
                for idx, chunk_text in enumerate(page_chunks):
                    chunks.append({
                        "text": chunk_text,
                        "metadata": {
                            "source": filename,
                            "page": page_num + 1,
                            "type": "pdf",
                            "section": f"Page {page_num + 1}"
                        }
                    })
    except Exception as e:
        logger.error(f"Error reading PDF {file_path}: {e}")
        
    return chunks

def extract_docx(file_path: str) -> List[Dict[str, Any]]:
    """Extracts text and tables from a DOCX file."""
    chunks = []
    filename = os.path.basename(file_path)
    
    try:
        doc = docx.Document(file_path)
        full_text = []
        
        # Extract paragraphs
        for para in doc.paragraphs:
            if para.text.strip():
                full_text.append(para.text)
                
        # Extract tables
        for table in doc.tables:
            for row in table.rows:
                row_text = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_text:
                    full_text.append(" | ".join(row_text))
                    
        combined_text = "\n".join(full_text)
        doc_chunks = split_into_chunks(combined_text)
        
        for idx, chunk_text in enumerate(doc_chunks):
            chunks.append({
                "text": chunk_text,
                "metadata": {
                    "source": filename,
                    "page": 1, # DOCX doesn't have native fixed page boundaries easily accessible
                    "type": "docx",
                    "section": f"Document Section"
                }
            })
    except Exception as e:
        logger.error(f"Error reading DOCX {file_path}: {e}")
        
    return chunks

def extract_pptx(file_path: str) -> List[Dict[str, Any]]:
    """Extracts text slide-by-slide from a PPTX file."""
    chunks = []
    filename = os.path.basename(file_path)
    
    try:
        prs = Presentation(file_path)
        for slide_num, slide in enumerate(prs.slides):
            slide_text = []
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    slide_text.append(shape.text)
                    
            combined = "\n".join(slide_text)
            cleaned = clean_text(combined)
            if cleaned:
                slide_chunks = split_into_chunks(cleaned)
                for chunk_text in slide_chunks:
                    chunks.append({
                        "text": chunk_text,
                        "metadata": {
                            "source": filename,
                            "page": slide_num + 1,
                            "type": "pptx",
                            "section": f"Slide {slide_num + 1}"
                        }
                    })
    except Exception as e:
        logger.error(f"Error reading PPTX {file_path}: {e}")
        
    return chunks

def extract_xlsx_csv(file_path: str) -> List[Dict[str, Any]]:
    """Extracts tabular data from CSV or Excel files, formatting it into semantic chunks."""
    chunks = []
    filename = os.path.basename(file_path)
    ext = os.path.splitext(file_path)[1].lower()
    
    try:
        if ext == ".csv":
            df = pd.read_csv(file_path)
        else:
            df = pd.read_excel(file_path)
            
        # Standardize columns and fill NA
        df = df.fillna("")
        
        # We chunk by groups of rows to preserve table semantics
        rows_per_chunk = 10
        for start_row in range(0, len(df), rows_per_chunk):
            end_row = min(start_row + rows_per_chunk, len(df))
            sub_df = df.iloc[start_row:end_row]
            
            # Format chunk as a Markdown Table
            markdown_table = sub_df.to_markdown(index=False)
            
            chunks.append({
                "text": markdown_table,
                "metadata": {
                    "source": filename,
                    "page": (start_row // rows_per_chunk) + 1,
                    "type": ext.strip("."),
                    "section": f"Rows {start_row + 1} to {end_row}"
                }
            })
    except Exception as e:
        logger.error(f"Error reading spreadsheet {file_path}: {e}")
        
    return chunks

def extract_txt_md_html(file_path: str) -> List[Dict[str, Any]]:
    """Extracts text from TXT, Markdown, or HTML files."""
    chunks = []
    filename = os.path.basename(file_path)
    ext = os.path.splitext(file_path)[1].lower().strip(".")
    
    try:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
            
        if ext == "html":
            # Basic strip HTML tags
            content = re.sub(r'<[^>]+>', ' ', content)
            
        cleaned = clean_text(content)
        doc_chunks = split_into_chunks(cleaned)
        
        for idx, chunk_text in enumerate(doc_chunks):
            chunks.append({
                "text": chunk_text,
                "metadata": {
                    "source": filename,
                    "page": 1,
                    "type": ext,
                    "section": "Document Content"
                }
            })
    except Exception as e:
        logger.error(f"Error reading text/html file {file_path}: {e}")
        
    return chunks

def extract_image(file_path: str) -> List[Dict[str, Any]]:
    """Extracts text from PNG, JPG, JPEG files using OCR."""
    chunks = []
    filename = os.path.basename(file_path)
    
    try:
        img = Image.open(file_path)
        ocr_text = ""
        
        if pytesseract:
            try:
                ocr_text = pytesseract.image_to_string(img)
            except Exception as ocr_err:
                logger.warning(f"Pytesseract failed: {ocr_err}. Falling back to metadata-only explanation.")
                ocr_text = f"[Scanned Image: {filename}. OCR is currently unavailable on the backend host because the tesseract binary was not found or is misconfigured.]"
        else:
            ocr_text = f"[Scanned Image: {filename}. pytesseract library is not loaded. Implement OCR locally to extract text.]"
            
        cleaned = clean_text(ocr_text)
        if not cleaned:
            cleaned = f"[Scanned Image: {filename} - No extractable text found.]"
            
        img_chunks = split_into_chunks(cleaned)
        for chunk_text in img_chunks:
            chunks.append({
                "text": chunk_text,
                "metadata": {
                    "source": filename,
                    "page": 1,
                    "type": "image",
                    "section": "Image Content"
                }
            })
    except Exception as e:
        logger.error(f"Error reading image {file_path}: {e}")
        
    return chunks

def process_document(file_path: str) -> List[Dict[str, Any]]:
    """Router function to extract chunks based on file extension."""
    ext = os.path.splitext(file_path)[1].lower()
    
    if ext == ".pdf":
        return extract_pdf(file_path)
    elif ext in [".docx", ".doc"]:
        return extract_docx(file_path)
    elif ext in [".pptx", ".ppt"]:
        return extract_pptx(file_path)
    elif ext in [".xlsx", ".xls", ".csv"]:
        return extract_xlsx_csv(file_path)
    elif ext in [".txt", ".md", ".html", ".htm"]:
        return extract_txt_md_html(file_path)
    elif ext in [".png", ".jpg", ".jpeg", ".webp"]:
        return extract_image(file_path)
    else:
        logger.warning(f"Unsupported file format: {ext}")
        return []
