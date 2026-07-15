# Technical Stack & Architecture Details - AI Document Analysis Agent

This document lists the detailed technologies, libraries, and architectural patterns used to construct the Grounded AI Document Analysis Application.

---

## 💻 Frontend Technology Stack

The client application is built with a modern, high-performance web stack:

- **Next.js 15 (React 19 & TypeScript)**: Utilizes App Router architectures for clean layout loading, reactive state management, and optimized Client Side Rendering (CSR).
- **Tailwind CSS v4**: Powers the premium, minimalist glassmorphic design system. Custom utility states are defined in CSS variables to support dynamic Light and Dark mode transitions seamlessly.
- **Framer Motion**: Animates the user experience with smooth card hover transitions, folding tabs, typing state indicators, modal fade-ins, and flip-style card states.
- **Lucide React**: Provides the vector graphic icon set for sidebar file type listings, audit dashboard metrics, and toolbar actions.
- **React Markdown (`react-markdown` & `remark-gfm`)**: Processes streamed response chunks into clean structured HTML, including formatting code blocks, bullet points, headers, and Markdown tables.

---

## ⚙️ Backend Technology Stack

The server-side component is a FastAPI ASGI service running on Python 3.12:

- **FastAPI**: Handles high-performance asynchronous REST endpoints, multipart form file uploads, Server-Sent Events (SSE) streaming, and mounts dynamic OpenAPI/Swagger documentation.
- **Uvicorn**: Serves as the lightweight, production-grade ASGI web server.
- **PyMuPDF (`fitz`)**: Performs layout-aware text extraction from PDF files page-by-page.
- **python-docx**: Reads paragraphs and table matrices from Microsoft Word (`.docx`) files.
- **python-pptx**: Iterates through PowerPoint slides, extracting text frames from individual shapes.
- **Pandas (`pandas` & `openpyxl`)**: Parses `.csv` and `.xlsx` spreadsheets and automatically transforms data row ranges into highly readable Markdown tables for optimal LLM context grounding.
- **Pillow & Pytesseract**: Processes image files (`.png`, `.jpg`, `.jpeg`) and attempts optical character recognition (OCR).
- **FAISS (`faiss-cpu`)**: A high-efficiency library for dense vector similarity search. Computes and indexes the semantic chunks using Flat L2 space matrices.
- **Azure OpenAI SDK (`openai.AzureOpenAI`)**: Powers vector embedding generation (e.g. `text-embedding-3-small` / `text-embedding-ada-002`) and chat streaming completions (GPT-4o).
- **Sentence-Transformers (`all-MiniLM-L6-v2`)**: Serves as an offline CPU fallback for vector embeddings generation to ensure immediate operation if the Azure OpenAI Embeddings deployment is unavailable.

---

## 🏗️ Architectural Patterns

1. **Strictly Grounded RAG (Retrieval-Augmented Generation)**:
   - User queries are embedded and compared against the FAISS index to pull the top 5 nearest context chunks.
   - The system prompt restricts the LLM from using pre-trained external knowledge. If facts are absent from the context, the agent strictly returns: *"I couldn't find that information in the uploaded document."*
   
2. **Dynamic Citation Mapping**:
   - The LLM cites statements using `[Filename, Page X]` tokens.
   - The frontend parses these tokens dynamically and replaces them with interactive citation tags. Clicking a tag displays the exact reference snippet extracted from the FAISS database.

3. **Gamification Engine**:
   - Compiles quizzes with custom selection checks and flashcard flip states to allow users to interactively test their knowledge of the uploaded document contents.
