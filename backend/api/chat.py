import json
import logging
from fastapi import APIRouter, Body, HTTPException
from fastapi.responses import StreamingResponse
from typing import List, Dict, Any
from services.chat_service import chat_service
from services.upload_service import upload_service
from rag.retriever import retrieve_grounded_context
from database.db import file_db
from config.config import settings
from parsers import parse_document
import os

router = APIRouter()
logger = logging.getLogger("chat_router")

@router.post("/api/chat")
async def chat_endpoint(
    messages: List[Dict[str, Any]] = Body(..., description="Chat message history"),
    temperature: float = Body(0.3, description="Sampling temperature"),
    file_names: List[str] = Body(None, description="Chronological active files list for this session")
):
    # Retrieve last user query
    last_user_msg = next((m["content"] for m in reversed(messages) if m["role"] == "user"), None)
    if not last_user_msg:
        raise HTTPException(status_code=400, detail="No user query found in conversation history.")

    # Determine files to query (Context Switching Rules)
    target_files = None
    if file_names and len(file_names) > 0:
        query_lower = last_user_msg.lower()
        comparison_keywords = ["compare", "comparison", "vs", "versus", "difference", "both", "all", "previous", "first file", "second file", "older"]
        
        # Check if any previous filename is mentioned in the query
        mentions_previous = False
        if len(file_names) > 1:
            for prev_file in file_names[:-1]:
                if prev_file.lower() in query_lower:
                    mentions_previous = True
                    break
                    
        is_comparison = any(k in query_lower for k in comparison_keywords) or mentions_previous
        
        if is_comparison:
            target_files = file_names
            logger.info(f"Comparison query detected. Querying all session files: {target_files}")
        else:
            # Default to only the most recently uploaded file
            target_files = [file_names[-1]]
            logger.info(f"Targeting active context file: {target_files}")

    # Query vector database with active target files
    if file_names and len(file_names) > 0:
        retrieved_chunks = retrieve_grounded_context(last_user_msg, k=5, file_names=target_files)
    else:
        retrieved_chunks = []
    
    # Return EventStream response
    return StreamingResponse(
        chat_service.stream_chat(messages, retrieved_chunks, temperature),
        media_type="text/event-stream"
    )

@router.post("/api/doc-feature")
async def document_feature_endpoint(
    file_id: str = Body(..., embed=True),
    feature: str = Body(..., embed=True)
):
    """
    Handles Summarize, Simplify, Flashcards, Quizzes, etc.
    """
    found = [f for f in file_db.list_files() if f["id"] == file_id]
    if not found:
        raise HTTPException(status_code=404, detail="File metadata not found.")
        
    filename = found[0]["name"]
    file_path = os.path.join(settings.UPLOADS_DIR, filename)
    
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Raw document missing.")
        
    try:
        raw_chunks = parse_document(file_path)
        context = "\n\n".join([c["text"] for c in raw_chunks[:8]]) # Limit context size for simple actions
        
        # Build tool prompt
        prompt = ""
        is_json = False
        
        if feature == "summarize":
            prompt = f"Provide a clean, comprehensive summary of the following document content:\n\n{context}"
        elif feature == "simplify":
            prompt = f"Simplify the following text so it is easy to understand. Keep key points:\n\n{context}"
        elif feature == "explain":
            prompt = f"Explain the key technical terms and core concepts present in the following text:\n\n{context}"
        elif feature == "action_items":
            prompt = f"Extract all action items, milestones, deadlines, and responsibilities from the following content:\n\n{context}"
        elif feature == "extract_tables":
            prompt = f"Extract any structured data or tables present in the text and format them as clear Markdown tables:\n\n{context}"
        elif feature == "quizzes":
            prompt = f"Based on the following context, generate a 3-question multiple-choice quiz in JSON format. Return ONLY a valid JSON array of objects with keys 'question', 'options' (array of 4 strings), and 'correct_answer' (index 0-3). Do not output markdown code blocks or wrapper brackets:\n\n{context}"
            is_json = True
        elif feature == "flashcards":
            prompt = f"Based on the following context, generate 5 flashcards for key terms. Return ONLY a valid JSON array of objects with keys 'front' (the term/concept) and 'back' (the explanation). Do not output markdown code blocks or wrapper brackets:\n\n{context}"
            is_json = True
        else:
            raise HTTPException(status_code=400, detail="Invalid feature selection.")

        # Invoke Azure OpenAI directly
        if not chat_service.client:
            raise HTTPException(status_code=500, detail="Azure OpenAI credentials not configured.")
            
        response = chat_service.client.chat.completions.create(
            model=settings.AZURE_OPENAI_DEPLOYMENT,
            messages=[
                {"role": "system", "content": "You are a precise document parser. Return answers grounded only in the context."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3
        )
        
        res_text = response.choices[0].message.content.strip()
        
        # Strip markdown syntax if it wraps JSON output
        if is_json:
            if res_text.startswith("```json"):
                res_text = res_text[7:]
            if res_text.endswith("```"):
                res_text = res_text[:-3]
            res_text = res_text.strip()
            
            try:
                parsed_json = json.loads(res_text)
                return {"result": parsed_json, "format": "json"}
            except Exception:
                # If json loading failed, return raw string fallback
                return {"result": res_text, "format": "text"}
                
        return {"result": res_text, "format": "text"}
        
    except Exception as e:
        logger.error(f"Error running document feature: {e}")
        raise HTTPException(status_code=500, detail=str(e))
