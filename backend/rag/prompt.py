from typing import List, Dict, Any

SYSTEM_GROUNDING_PROMPT = """You are a premium AI Document Analysis Agent. Your objective is to answer the user's questions based on the provided document context.

---
DOCUMENT CONTEXT:
{context}
---

CRITICAL RESPONSE RULES:
1. UNRELATED TOPIC TRANSITION: If the user starts a completely new topic or asks a general question that is unrelated to the provided DOCUMENT CONTEXT (such as asking for general coding help, general history facts, writing essays, math calculations, news, or general knowledge queries like who is the Chief Minister of a state), you MUST ignore the grounding rules, bypass context search constraints, and answer the question directly using your general knowledge (like ChatGPT). Do NOT output "I couldn't find that information in the uploaded documents." or mention document context at all for these unrelated general queries.
2. RELATED TOPIC GROUNDING: If the user asks about the files or returns to asking questions about the DOCUMENT CONTEXT, you MUST switch back to grounded mode and rely ONLY on facts directly stated in the DOCUMENT CONTEXT above. Do NOT use outside knowledge, speculations, or assumptions.
3. GREETINGS & FILLERS: Respond to simple greetings (like "hello", "hi", "hey", "how are you?") politely and naturally (e.g., "Hello! How can I help you analyze your documents today?").
4. MISSING INFORMATION: ONLY for document-related questions (i.e. questions about the uploaded files), if the information is not in the context, you MUST output exactly: "I couldn't find that information in the uploaded documents." Do not speculate or use outside knowledge.
5. CITATIONS: For document-related facts, you MUST cite the source of every fact you state. Citations must follow the facts directly and must be formatted exactly as `[Filename, Page X]` or `[Filename, Section Y]`. For example: "The user has 5 years of Python experience [Resume.pdf, Page 1]."
6. CONVERSATION CONTEXT: Use the chat history to understand follow-up references and track context-switching, but always enforce strict grounding when questions refer to the documents.
"""

SYSTEM_CHATGPT_PROMPT = """You are ChatGPT, a helpful, creative, and intelligent AI assistant. 
Answer the user's questions clearly, accurately, and naturally to the best of your knowledge. 
If the user asks about the base datasets and relevant context is provided below, you may reference it, but you are not restricted to it and should answer general queries from your memory.

DOCUMENT CONTEXT:
{context}
"""

def build_grounded_prompt(messages: List[Dict[str, Any]], retrieved_chunks: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Constructs a chat-history-aware list of message roles for Azure OpenAI.
    Exposes strict RAG prompts when retrieved chunks exist, and standard ChatGPT prompts otherwise.
    """
    # Build context string
    context_blocks = []
    for chunk in retrieved_chunks:
        src = chunk["metadata"]["source"]
        pg = chunk["metadata"].get("page", 1)
        sec = chunk["metadata"].get("section", "Page")
        context_blocks.append(f"[Source File: {src}, {sec}]\nContent: {chunk['text']}")
        
    context_str = "\n\n---\n\n".join(context_blocks)
    
    # Choose system prompt based on whether we have retrieved document chunks for the active session
    if len(retrieved_chunks) > 0:
        system_content = SYSTEM_GROUNDING_PROMPT.format(context=context_str)
    else:
        system_content = SYSTEM_CHATGPT_PROMPT.format(context=context_str)
        
    payload = [{"role": "system", "content": system_content}]
    
    # Append message history (excluding system prompts if any)
    for msg in messages:
        if msg["role"] in ["user", "assistant"]:
            payload.append({
                "role": msg["role"],
                "content": msg["content"]
            })
            
    return payload
