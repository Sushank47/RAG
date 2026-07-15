import logging
from typing import List
try:
    from pptx import Presentation
except ImportError:
    Presentation = None

logger = logging.getLogger("pptx_parser")

def extract_pptx_slides(file_path: str) -> List[str]:
    """Parses PowerPoint presentation slides. Returns a list of text strings representing each slide."""
    slides_text = []
    
    if not Presentation:
        logger.warning("python-pptx package is not installed. Skipping PPTX parsing.")
        return ["PowerPoint parser package python-pptx is missing on the server."]

    try:
        prs = Presentation(file_path)
        for idx, slide in enumerate(prs.slides):
            slide_content = []
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    slide_content.append(shape.text.strip())
            
            slides_text.append("\n".join(slide_content))
    except Exception as e:
        logger.error(f"Error parsing PowerPoint presentation {file_path}: {e}")
        
    return slides_text
