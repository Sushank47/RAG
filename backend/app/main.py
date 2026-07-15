import os
import sys
import uvicorn

# Find the parent backend/ directory path
parent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

if __name__ == "__main__":
    print("Redirecting uvicorn runner to the upgraded backend/main.py architecture...")
    # Using app_dir parameter points uvicorn to look inside backend/ for main:app
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, app_dir=parent_dir)
