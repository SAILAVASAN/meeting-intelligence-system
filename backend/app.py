import os
from fastapi import FastAPI, UploadFile, File, Header, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional, List
import db
import rag
import traceback
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load local environment configuration
env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
if os.path.exists(env_path):
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                os.environ[key.strip()] = val.strip()

app = FastAPI(title="Meeting Intelligence API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_api_key(authorization: Optional[str] = Header(None)) -> str:
    """Extract Gemini API key from environment or header."""
    env_key = os.environ.get("GEMINI_API_KEY")
    if env_key:
        return env_key
        
    if authorization and authorization.startswith("Bearer "):
        return authorization.split(" ")[1]
        
    raise HTTPException(
        status_code=401,
        detail="Missing or invalid Gemini API Key. Please configure it in Settings."
    )

@app.get("/api/status")
def get_status():
    return {
        "api_key_configured": bool(os.environ.get("GEMINI_API_KEY"))
    }

@app.post("/api/meetings/upload")
async def upload_meeting(
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(None)
):
    api_key = get_api_key(authorization)
    filename = file.filename
    
    try:
        content_bytes = await file.read()
        
        if filename.lower().endswith(".pdf"):
            logger.info(f"Extracting text from PDF: {filename}")
            import io
            from pypdf import PdfReader
            pdf_file = io.BytesIO(content_bytes)
            reader = PdfReader(pdf_file)
            text_content = ""
            for page in reader.pages:
                page_text = page.extract_text()
                if page_text:
                    text_content += page_text + "\n"
        else:
            text_content = content_bytes.decode("utf-8", errors="ignore")
        
        turns = rag.parse_transcript(text_content)
        if not turns:
            raise HTTPException(
                status_code=400,
                detail="Could not parse any speaker turns from the uploaded file. Please verify the transcript format e.g. '[00:03:12] Name: text'."
            )
            
        logger.info(f"Parsed {len(turns)} turns from {filename}")
        
        gemini = rag.GeminiClient(api_key)
        
        logger.info("Extracting insights using Gemini structured JSON outputs...")
        insights = gemini.extract_insights(text_content)
        title = insights.get("title", filename)
        summary = insights.get("summary", "")
        extracted_items = []
        
        for d in insights.get("decisions", []):
            extracted_items.append({
                "type": "decision",
                "text": d["text"],
                "speaker": d["speaker"],
                "timestamp": rag.timestamp_to_seconds(d["timestamp"]),
                "turn_index": None
            })
            
        for a in insights.get("action_items", []):
            extracted_items.append({
                "type": "action_item",
                "text": a["text"],
                "speaker": a["speaker"],
                "timestamp": rag.timestamp_to_seconds(a["timestamp"]),
                "turn_index": None
            })
            
        logger.info("Chunking turns (RAG child chunks)...")
        chunks = rag.chunk_turns(turns, chunk_size=3, overlap=1)
        logger.info(f"Generated {len(chunks)} child chunks")
        
        logger.info("Generating embeddings...")
        for c in chunks:
            c["embedding"] = gemini.embed_text(c["text"])
            
        meeting_id = db.save_meeting(
            filename=filename,
            title=title,
            turns_list=turns,
            chunks_list=chunks,
            extractions_list=extracted_items,
            summary=summary
        )
        
        return {
            "success": True,
            "meeting_id": meeting_id,
            "title": title,
            "turns_count": len(turns),
            "chunks_count": len(chunks),
            "decisions_count": len(insights.get("decisions", [])),
            "action_items_count": len(insights.get("action_items", []))
        }
        
    except HTTPException as he:
        raise he
    except Exception as ex:
        logger.error(f"Error uploading meeting: {ex}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(ex))

@app.get("/api/meetings")
def list_meetings():
    try:
        return db.get_meetings()
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.get("/api/meetings/{meeting_id}")
def get_meeting(meeting_id: int):
    details = db.get_meeting_details(meeting_id)
    if not details:
        raise HTTPException(status_code=404, detail="Meeting not found")
    return details

@app.delete("/api/meetings/{meeting_id}")
def delete_meeting_endpoint(meeting_id: int):
    try:
        success = db.delete_meeting(meeting_id)
        return {"success": success}
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.get("/api/action-items")
def get_action_items():
    try:
        return db.get_all_extractions()
    except Exception as ex:
        raise HTTPException(status_code=500, detail=str(ex))

@app.post("/api/chat")
def chat_with_rag(
    query: str = Body(..., embed=True),
    meeting_id: Optional[int] = Body(None),
    speaker: Optional[str] = Body(None),
    top_k: int = Body(5),
    authorization: Optional[str] = Header(None)
):
    api_key = get_api_key(authorization)
    
    try:
        # Quick-response greetings
        clean_query = query.strip().lower().rstrip('?!.')
        greetings = {"hi", "hello", "hey", "hola", "greetings", "good morning", "good afternoon"}
        if clean_query in greetings:
            return {
                "answer": "Hi! I am MeetIntel AI, your conversational meeting assistant. How can I help you today?",
                "sources": []
            }

        chunks = db.get_all_chunks(meeting_id)
        if not chunks:
            return {
                "answer": "I don't see any meetings uploaded yet. Please upload a meeting transcript first.",
                "sources": []
            }
            
        meetings_list = db.get_meetings()
        m_title_map = {m["id"]: m["title"] for m in meetings_list}
        for c in chunks:
            c["meeting_title"] = m_title_map.get(c["meeting_id"], "Unknown Meeting")
            
        if speaker and speaker.strip():
            spk_query = speaker.strip().lower()
            chunks = [c for c in chunks if spk_query in c["text"].lower()]
            
        if not chunks:
            return {
                "answer": f"I couldn't find any segments where speaker '{speaker}' was active in the selected context.",
                "sources": []
            }
            
        gemini = rag.GeminiClient(api_key)
        query_vector = gemini.embed_text(query)
        
        top_chunks = rag.vector_search(query_vector, chunks, top_k=top_k)
        if not top_chunks or top_chunks[0]["similarity"] < 0.15:
            return {
                "answer": "I don't see this discussed in the provided meeting logs (similarity matches below key threshold).",
                "sources": []
            }
            
        # Retrieve expanded context around matching segments
        for c in top_chunks:
            parent_start = max(0, c["start_turn_index"] - 2)
            parent_end = c["end_turn_index"] + 2
            parent_turns = db.get_turns_in_range(c["meeting_id"], parent_start, parent_end)
            texts = []
            for t in parent_turns:
                t_str = rag.seconds_to_timestamp(t['timestamp'])
                # Prefix matched turns with * indicator, indent others
                is_match = c["start_turn_index"] <= t["turn_index"] <= c["end_turn_index"]
                prefix = "  * " if is_match else "    "
                texts.append(f"{prefix}[{t_str}] {t['speaker']}: {t['text']}")
                
            c["text"] = "\n".join(texts)
            
        answer = gemini.answer_query(query, top_chunks)
        
        return {
            "answer": answer,
            "sources": top_chunks
        }
        
    except Exception as ex:
        logger.error(f"Error in chat endpoint: {ex}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(ex))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
