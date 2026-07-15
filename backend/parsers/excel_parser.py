import pandas as pd
import logging
import os
from typing import List

logger = logging.getLogger("excel_parser")

def extract_spreadsheet_text(file_path: str) -> List[str]:
    """Parses Excel/CSV sheets and converts rows to structured Markdown tables."""
    sections = []
    filename = os.path.basename(file_path)
    
    try:
        if file_path.endswith(".csv"):
            df = pd.read_csv(file_path)
            # Render dataframe as markdown table
            sections.append(df.to_markdown(index=False))
        else:
            xl = pd.ExcelFile(file_path)
            for sheet_name in xl.sheet_names:
                df = xl.parse(sheet_name)
                if not df.empty:
                    sections.append(f"Sheet Name: {sheet_name}\n\n{df.to_markdown(index=False)}")
    except Exception as e:
        logger.error(f"Error parsing spreadsheet {filename}: {e}")
        
    return sections
