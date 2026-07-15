# Grounded AI Document Analysis Agent (ChatGPT-Style)

A production-ready AI Document Analysis Web Application built on **FastAPI (Python)** and **Next.js 15 (React/TypeScript/Tailwind CSS)**. It allows users to upload documents (PDF, Word, PPTX, Excel, CSV, TXT, MD, HTML) and images (PNG, JPG, JPEG) to chat with an AI assistant that answers questions grounded *strictly* in the uploaded content.

The app functions as an intelligent agent, automatically parsing layout details and presenting grounded citations (e.g. `[Filename.pdf, Page X]`) for every statement, with a collapsible sidebar detailing document summaries and interactive quizzes/flashcards generated dynamically from the context.

---

## Key Features

1. **ChatGPT-Style Layout**: Elegant dark/light glassmorphic workspace, drag-and-drop file panel, action buttons (Copy, Stop, Regenerate), and auto-scroll.
2. **Strict RAG Grounding**: The assistant relies strictly on context chunks from vector DB queries. If information is not found in the documents, it states: *"I couldn't find that information in the uploaded document."* avoiding speculative hallucinations.
3. **Interactive Citations**: Clickable citations pointing to the source file and page. Clicking a citation opens a modal overlay showing the exact matching grounding reference text chunk.
4. **Interactive Quick Actions**: Toolbar to Summarize, Simplify, Explain Concepts, and extract tables.
5. **Dynamic Gamification**: Generates interactive Multiple Choice Quizzes and flip-style Flashcards from the document content.
6. **Local Vector Database**: FAISS index storage built on top of Azure OpenAI embeddings, with an automatic local HuggingFace `SentenceTransformer` CPU fallback if Azure embeddings aren't deployed.
7. **OCR Processing**: Ingests screenshots and images using Pillow and PyMuPDF layouts.

---

## Folder Structure

```
project/                  # Workspace root
  backend/
    app/
      main.py             # FastAPI REST Endpoints & proxy router
      document_processor.py # PDF/DOCX/Spreadsheets/Image OCR extraction logic
      vector_store.py     # Local FAISS index & metadata JSON management
      openai_client.py    # Azure OpenAI chat streaming & document completions
    requirements.txt      # Python dependencies
  frontend/
    src/
      app/
        page.tsx          # Premium Next.js main chat & dashboard component
        globals.css       # Tailwind config, transitions, and glassmorphic helpers
        layout.tsx        # React global viewport structure
  uploads/                # Stored raw uploaded source files
  vector_db/              # Persisted FAISS index & files.json registry
  .env                    # Environment config
  README.md
```

---

## Environment Configuration

Create a `.env` file in the workspace root containing the credentials provided by the user.

```env
AZURE_OPENAI_API_KEY=<YOUR_AZURE_OPENAI_API_KEY_HERE>
AZURE_OPENAI_ENDPOINT=https://faqbot.openai.azure.com/
AZURE_OPENAI_DEPLOYMENT=faqbot-openai
AZURE_OPENAI_API_VERSION=2024-12-01-preview
EMBEDDING_MODEL=text-embedding-3-small

AZURE_SEARCH_KEY=<YOUR_AZURE_SEARCH_KEY_HERE>
AZURE_SEARCH_ENDPOINT=https://askmydocs-demo.search.windows.net
AZURE_SEARCH_INDEX=documents
```

---

## Setup & Running Instructions

### 1. Run Python Backend

Navigate to `backend`, activate virtual environment, install requirements, and boot up `uvicorn`:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python app/main.py
```

FastAPI server will listen on `http://localhost:8000`. You can inspect the interactive swagger docs at `http://localhost:8000/docs`.

### 2. Run Next.js Frontend

Navigate to `frontend`, install dependencies, and launch dev server:

```bash
cd frontend
npm install
npm run dev
```

The React frontend client will open on port 3000 (or fall back to `http://localhost:3002`).

---

## Grounded Citation Format

When responses stream, they embed tags like `[Resume.pdf, Page 2]` or `[Spreadsheet.csv, Section Rows 1 to 10]`.
Clicking the citation tag will open a modal highlighting the exact ground truth context string extracted from the document index.
