import os
import json
import logging
from typing import List, Dict, Any, AsyncGenerator
from openai import AzureOpenAI

logger = logging.getLogger("openai_client")

class OpenAIClient:
    def __init__(self):
        self.api_key = os.getenv("AZURE_OPENAI_API_KEY")
        self.endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
        self.api_version = os.getenv("AZURE_OPENAI_API_VERSION", "2024-12-01-preview")
        self.deployment = os.getenv("AZURE_OPENAI_DEPLOYMENT", "faqbot-openai")
        
        self.client = None
        if self.api_key and self.endpoint:
            try:
                # Clean endpoint
                cleaned_endpoint = self.endpoint.strip().rstrip("/")
                self.client = AzureOpenAI(
                    api_key=self.api_key,
                    api_version=self.api_version,
                    azure_endpoint=cleaned_endpoint
                )
                logger.info("Azure OpenAI Client initialized for chat completions.")
            except Exception as e:
                logger.error(f"Failed to initialize Azure OpenAI Client for chat: {e}")

    def is_configured(self) -> bool:
        return self.client is not None

    async def chat_stream(
        self, 
        messages: List[Dict[str, Any]], 
        retrieved_chunks: List[Dict[str, Any]],
        temperature: float = 0.3
    ) -> AsyncGenerator[str, None]:
        """Streams grounded chat completions from Azure OpenAI."""
        if not self.client:
            logger.error("Azure OpenAI client is not initialized.")
            yield "data: " + json.dumps({"error": "Azure OpenAI client is not initialized. Please check backend .env settings."}) + "\n\n"
            return
            
        # Format the context
        context_items = []
        for chunk in retrieved_chunks:
            meta = chunk["metadata"]
            source = meta.get("source", "Unknown Document")
            page = meta.get("page", 1)
            context_items.append(f"[Source File: {source}, Page/Section: {page}]\nContent: {chunk['text']}")
            
        context = "\n\n".join(context_items) if context_items else "No documents uploaded or no relevant matches found."
        
        # Grounding system prompt
        system_prompt = f"""You are an AI Document Analysis Agent. Your objective is to answer the user's questions based strictly and ONLY on the provided document context.

---
DOCUMENT CONTEXT:
{context}
---

CRITICAL RESPONSE RULES:
1. GROUNDEDNESS: Rely ONLY on facts directly stated in the DOCUMENT CONTEXT above. Do NOT use outside knowledge, speculations, or assumptions.
2. MISSING INFORMATION: If the answer cannot be found in the DOCUMENT CONTEXT, you MUST answer exactly: "I couldn't find that information in the uploaded document." Do not say anything else or speculate.
3. CITATIONS: You MUST cite the source of every fact you state. Citations must follow the facts directly and must be formatted exactly as `[Filename, Page X]` or `[Filename, Section Y]`. For example: "The applicant has 5 years of Python experience [Resume.pdf, Page 1]."
4. OBJECTIVE TONE: Speak in a professional, clear, and direct manner. Avoid flowery preambles.
5. CONVERSATION CONTEXT: Use the chat history to understand follow-up references, but always ground the answers in the document context.
"""

        # Reconstruct messages, prepending system prompt
        full_messages = [{"role": "system", "content": system_prompt}]
        for msg in messages:
            # Clean up user and assistant messages
            full_messages.append({"role": msg["role"], "content": msg["content"]})
            
        try:
            response = self.client.chat.completions.create(
                model=self.deployment,
                messages=full_messages,
                temperature=temperature,
                stream=True
            )
            
            for chunk in response:
                if len(chunk.choices) > 0:
                    delta = chunk.choices[0].delta
                    if delta.content:
                        yield f"data: {json.dumps({'content': delta.content})}\n\n"
                        
            # Yield end of stream signal
            yield "data: [DONE]\n\n"
            
        except Exception as e:
            logger.error(f"Error in chat streaming completions: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    def analyze_resume(self, resume_text: str) -> Dict[str, Any]:
        """Analyzes a resume and returns a structured JSON audit report."""
        if not self.client:
            raise ValueError("Azure OpenAI client is not initialized.")
            
        system_prompt = """You are a world-class Applicant Tracking System (ATS) auditor and hiring manager.
Analyze the provided resume text and generate a structured review JSON.
You must return a valid, clean JSON object, and ONLY the JSON object. Do not include markdown code block formatting (```json) in your raw response string.

Your output must follow this JSON schema:
{
  "summary": "Short 2-3 sentence professional overview of the candidate.",
  "technical_skills": ["list", "of", "languages", "frameworks", "tools", "databases"],
  "soft_skills": ["list", "of", "soft", "skills"],
  "experience_summary": "Comprehensive summary of their work history and professional journey.",
  "education_summary": "Summary of academic qualifications and schools attended.",
  "certifications": ["list", "of", "certifications", "licenses"],
  "strengths": ["3-5 strengths with concrete justifications"],
  "weaknesses": ["2-3 areas for improvement or gaps in experience"],
  "ats_score": 85,
  "improvement_suggestions": ["list of actionable steps to formatting or text improvements"],
  "missing_keywords": ["list of target keywords for a modern Software Engineering or relative role"],
  "role_match": "High-level analysis of how their experience maps to software developer / tech roles",
  "suggested_questions": ["3 target interview questions custom-made for their background"],
  "cover_letter_draft": "Draft of a highly professional, matching cover letter.",
  "rewritten_summary": "An updated, high-impact professional summary suitable for resume header."
}
"""
        try:
            response = self.client.chat.completions.create(
                model=self.deployment,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Here is the resume text to analyze:\n\n{resume_text}"}
                ],
                temperature=0.2,
                response_format={"type": "json_object"}
            )
            
            content = response.choices[0].message.content
            return json.loads(content)
        except Exception as e:
            logger.error(f"Resume analysis failed: {e}")
            # Generate a mock structured response if error
            return {
                "error": f"Failed to run AI Resume Audit: {str(e)}",
                "summary": "Failed to analyze resume.",
                "technical_skills": [],
                "soft_skills": [],
                "experience_summary": "",
                "education_summary": "",
                "certifications": [],
                "strengths": [],
                "weaknesses": [],
                "ats_score": 0,
                "improvement_suggestions": [],
                "missing_keywords": [],
                "role_match": "",
                "suggested_questions": [],
                "cover_letter_draft": "",
                "rewritten_summary": ""
            }

    def document_quick_feature(self, doc_text: str, feature: str, target_lang: str = "English") -> Dict[str, Any]:
        """Runs quick features on document text (Summarize, Simplify, Flashcards, Quizzes, Compare, etc.)."""
        if not self.client:
            raise ValueError("Azure OpenAI client is not initialized.")
            
        prompts = {
            "summarize": "Provide a clean, bulleted summary of the main points of the text.",
            "simplify": "Explain the text in simple terms suitable for a non-technical audience (5th-grade level).",
            "explain": "Provide a comprehensive explanation of the concepts discussed in the text.",
            "translate": f"Translate the following text accurately into {target_lang}.",
            "flashcards": "Extract 5 key concepts or terms from the text and format them as Flashcards. Output as JSON array of objects with 'front' and 'back' fields.",
            "quizzes": "Create a 3-question multiple choice quiz based on the text. Output as JSON array of objects with 'question', 'options' (list of 4 strings), and 'correct_answer' (index 0-3).",
            "extract_tables": "Find and format all tabular or structured data into Markdown tables.",
            "action_items": "Extract a list of tasks, action items, or next steps found in the text with assigned names/roles if visible."
        }
        
        prompt_instruction = prompts.get(feature, "Summarize the text.")
        
        system_prompt = f"""You are a professional document analyst. Perform the following action on the provided text:
"{prompt_instruction}"

If the task requests JSON output (like flashcards or quizzes), make sure your response is valid JSON and ONLY the JSON content. Do not include backticks (```json).
Otherwise, format your response in readable Markdown.
"""
        try:
            # We enforce JSON response format if quiz or flashcards
            response_format = {"type": "json_object"} if feature in ["flashcards", "quizzes"] else {"type": "text"}
            
            response = self.client.chat.completions.create(
                model=self.deployment,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Text to analyze:\n\n{doc_text[:12000]}"} # truncate if very long
                ],
                temperature=0.3,
                response_format=response_format
            )
            
            content = response.choices[0].message.content.strip()
            
            if feature in ["flashcards", "quizzes"]:
                return {"result": json.loads(content), "format": "json"}
            else:
                return {"result": content, "format": "markdown"}
                
        except Exception as e:
            logger.error(f"Quick feature {feature} failed: {e}")
            return {"error": str(e), "result": "Failed to generate feature."}
