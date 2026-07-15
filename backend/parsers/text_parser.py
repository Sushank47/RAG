import logging
from typing import List
from bs4 import BeautifulSoup

logger = logging.getLogger("text_parser")

def extract_text_file(file_path: str) -> List[str]:
    """Parses plain text, markdown, or html file text contents."""
    sections = []
    try:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
            
        if file_path.endswith((".html", ".htm")):
            # Remove HTML tags using BeautifulSoup
            soup = BeautifulSoup(content, "html.parser")
            text = soup.get_text(separator="\n")
            sections.append(text)
        else:
            sections.append(content)
    except Exception as e:
        logger.error(f"Error parsing text file {file_path}: {e}")
        
    return sections
