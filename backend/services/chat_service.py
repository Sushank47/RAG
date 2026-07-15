import os
import json
import logging
from typing import AsyncGenerator, List, Dict, Any
from openai import AzureOpenAI
from config.config import settings
from rag.prompt import build_grounded_prompt

logger = logging.getLogger("chat_service")

class ChatService:
    def __init__(self):
        self.client = None
        if settings.AZURE_OPENAI_API_KEY and settings.AZURE_OPENAI_ENDPOINT:
            try:
                self.client = AzureOpenAI(
                    api_key=settings.AZURE_OPENAI_API_KEY,
                    azure_endpoint=settings.AZURE_OPENAI_ENDPOINT,
                    api_version=settings.AZURE_OPENAI_API_VERSION
                )
                logger.info("Azure OpenAI Chat Client initialized successfully.")
            except Exception as e:
                logger.error(f"Failed to initialize Azure OpenAI Chat Client: {e}")

    async def stream_chat(
        self, 
        messages: List[Dict[str, Any]], 
        retrieved_chunks: List[Dict[str, Any]],
        temperature: float = 0.3
    ) -> AsyncGenerator[str, None]:
        """
        Builds system prompt and yields SSE chunk payloads.
        """
        if not self.client:
            yield f"data: {json.dumps({'error': 'Azure OpenAI credentials not configured.'})}\n\n"
            yield "data: [DONE]\n\n"
            return
            
        payload = build_grounded_prompt(messages, retrieved_chunks)
        
        try:
            response = self.client.chat.completions.create(
                model=settings.AZURE_OPENAI_DEPLOYMENT,
                messages=payload,
                temperature=temperature,
                stream=True
            )
            
            for chunk in response:
                if len(chunk.choices) > 0:
                    delta = chunk.choices[0].delta
                    if hasattr(delta, "content") and delta.content:
                        yield f"data: {json.dumps({'content': delta.content})}\n\n"
                        
            yield "data: [DONE]\n\n"
            
        except Exception as e:
            logger.error(f"Azure OpenAI Completions Stream error: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
            yield "data: [DONE]\n\n"

chat_service = ChatService()
