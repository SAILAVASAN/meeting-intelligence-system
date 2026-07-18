import re
import httpx
import numpy as np
import json
import logging

logger = logging.getLogger(__name__)

# Helper to convert HH:MM:SS or MM:SS to seconds
def timestamp_to_seconds(t_str):
    try:
        parts = list(map(int, t_str.split(':')))
        if len(parts) == 3:
            return parts[0] * 3600 + parts[1] * 60 + parts[2]
        elif len(parts) == 2:
            return parts[0] * 60 + parts[1]
        return 0
    except Exception:
        return 0

# Helper to format seconds to HH:MM:SS
def seconds_to_timestamp(secs):
    hours = secs // 3600
    minutes = (secs % 3600) // 60
    seconds = secs % 60
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}"

def parse_transcript(text_content):
    """
    Parses transcripts into turns.
    Expected format: [00:03:12] Speaker Name: Message text
    Or: [03:12] Speaker Name: Message text
    """
    lines = text_content.strip().split('\n')
    turns = []
    current_turn = None
    
    # Regex to match "[HH:MM:SS] Speaker:" or "[MM:SS] Speaker:"
    pattern = re.compile(r'^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*([^:]+)\s*:\s*(.*)$')
    
    turn_index = 0
    for line in lines:
        line_str = line.strip()
        if not line_str:
            continue
            
        match = pattern.match(line_str)
        if match:
            if current_turn:
                turns.append(current_turn)
                
            t_str, speaker, text = match.groups()
            seconds = timestamp_to_seconds(t_str)
            
            current_turn = {
                "turn_index": turn_index,
                "speaker": speaker.strip(),
                "timestamp": seconds,
                "text": text.strip()
            }
            turn_index += 1
        else:
            if current_turn:
                current_turn["text"] += " " + line_str
                
    if current_turn:
        turns.append(current_turn)
        
    return turns

def chunk_turns(turns, chunk_size=4, overlap=1):
    """
    Groups speaker turns into chunks.
    Each chunk is a sliding window of turns to maintain conversation context.
    """
    chunks = []
    if not turns:
        return chunks
        
    chunk_index = 0
    i = 0
    while i < len(turns):
        group = turns[i : i + chunk_size]
        if not group:
            break
            
        texts = []
        for t in group:
            t_str = seconds_to_timestamp(t['timestamp'])
            texts.append(f"[{t_str}] {t['speaker']}: {t['text']}")
            
        chunk_text = "\n".join(texts)
        
        chunks.append({
            "chunk_index": chunk_index,
            "start_turn_index": group[0]['turn_index'],
            "end_turn_index": group[-1]['turn_index'],
            "text": chunk_text
        })
        
        chunk_index += 1
        i += (chunk_size - overlap)
        if chunk_size - overlap <= 0:
            break
            
    return chunks

class GeminiClient:
    def __init__(self, api_key: str):
        self.api_key = api_key
        self.client = httpx.Client(timeout=60.0)
        
    def embed_text(self, text: str) -> list[float]:
        """Generate text embedding vector."""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent?key={self.api_key}"
        headers = {"Content-Type": "application/json"}
        payload = {
            "content": {
                "parts": [{"text": text}]
            }
        }
        
        response = self.client.post(url, json=payload, headers=headers)
        if response.status_code != 200:
            raise Exception(f"Gemini Embedding API failed with status {response.status_code}: {response.text}")
            
        data = response.json()
        return data["embedding"]["values"]

    def extract_insights(self, transcript_text: str) -> dict:
        """Extract title, summary, decisions, and action items using structured JSON."""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key={self.api_key}"
        headers = {"Content-Type": "application/json"}
        
        schema = {
            "type": "OBJECT",
            "properties": {
                "title": { "type": "STRING", "description": "A short, professional title for the meeting." },
                "summary": { "type": "STRING", "description": "A concise executive summary of the meeting discussions, decisions, and action items." },
                "decisions": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "text": { "type": "STRING", "description": "The exact decision that was agreed upon." },
                            "speaker": { "type": "STRING", "description": "The speaker who proposed or approved the decision." },
                            "timestamp": { "type": "STRING", "description": "The timestamp string (e.g. '00:03:20') when it was decided." }
                        },
                        "required": ["text", "speaker", "timestamp"]
                    }
                },
                "action_items": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "text": { "type": "STRING", "description": "The specific action item or task assigned." },
                            "speaker": { "type": "STRING", "description": "The person assigned to the task, or 'Unassigned'." },
                            "timestamp": { "type": "STRING", "description": "The timestamp string (e.g. '00:03:12') when the task was discussed/assigned." }
                        },
                        "required": ["text", "speaker", "timestamp"]
                    }
                }
            },
            "required": ["title", "summary", "decisions", "action_items"]
        }
        
        prompt = f"""
        Analyze the following meeting transcript. Parse and extract:
        1. A suitable meeting Title.
        2. A comprehensive high-level Summary.
        3. A list of key Decisions made.
        4. A list of Action Items and who they are assigned to.
        
        Always associate the correct speaker name and timestamp with each decision and action item. If a decision or action item doesn't have an explicit owner, set 'speaker' to 'Unassigned' or the speaker who proposed it.
        
        Here is the transcript:
        ---
        {transcript_text}
        ---
        """
        
        payload = {
            "contents": [{
                "parts": [{"text": prompt}]
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": schema,
                "temperature": 0.1
            }
        }
        
        response = self.client.post(url, json=payload, headers=headers)
        if response.status_code != 200:
            raise Exception(f"Gemini Generate Content API failed with status {response.status_code}: {response.text}")
            
        res_data = response.json()
        try:
            content_text = res_data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(content_text)
        except (KeyError, IndexError, json.JSONDecodeError) as err:
            raise Exception(f"Failed to parse Gemini output: {err}. Raw response: {res_data}")

    def answer_query(self, query: str, context_chunks: list[dict]) -> str:
        """
        Answers a user query using the retrieved context chunks.
        Strictly instructs the model to answer based *only* on context and to cite timestamps and speakers.
        """
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key={self.api_key}"
        headers = {"Content-Type": "application/json"}
        
        context_str = "\n\n".join([
            f"--- Chunk from Meeting '{c.get('meeting_title', 'Unknown')}' ---\n{c['text']}"
            for c in context_chunks
        ])
        
        system_prompt = """You are a Meeting Intelligence AI assistant.
Your goal is to answer the user's questions about meeting discussions using only the provided context chunks.
For each statement or fact you cite in your response, you MUST attribute it to the speaker and timestamp from the text.
Use the format: [Speaker Name @ HH:MM:SS] (or [Speaker Name @ MM:SS] depending on the transcript).
For example: 'Priya proposed shipping the v2 API by Friday [Priya @ 00:03:12], which Tom agreed to, subject to QA approval [Tom @ 00:03:20].'

Constraints:
1. If the provided context does not contain enough information to answer the question, state: "I don't see this discussed in the provided meeting logs."
2. Do not make up facts or extrapolate beyond what is stated in the context.
3. Be professional, detailed, and clear.
"""

        prompt = f"""
        Context:
        {context_str}
        
        Question: {query}
        
        Answer:
        """
        
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": f"{system_prompt}\n\n{prompt}"}]
                }
            ],
            "generationConfig": {
                "temperature": 0.2
            }
        }
        
        response = self.client.post(url, json=payload, headers=headers)
        if response.status_code != 200:
            raise Exception(f"Gemini Generate Content API failed with status {response.status_code}: {response.text}")
            
        res_data = response.json()
        try:
            return res_data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError):
            raise Exception(f"Unexpected response structure from Gemini API: {res_data}")

# Local Vector Search
def vector_search(query_vector: list[float], chunks: list[dict], top_k=5) -> list[dict]:
    """
    Computes cosine similarity between query_vector and each chunk's embedding.
    Returns the top_k chunks sorted by descending similarity.
    """
    if not chunks:
        return []
        
    q_vec = np.array(query_vector, dtype=np.float32)
    q_norm = np.linalg.norm(q_vec)
    if q_norm == 0:
        return []
        
    results = []
    for c in chunks:
        c_vec = np.array(c['embedding'], dtype=np.float32)
        c_norm = np.linalg.norm(c_vec)
        if c_norm == 0:
            continue
            
        similarity = float(np.dot(q_vec, c_vec) / (q_norm * c_norm))
        c_copy = {k: v for k, v in c.items() if k != 'embedding'}
        c_copy['similarity'] = similarity
        results.append(c_copy)
        
    results.sort(key=lambda x: x['similarity'], reverse=True)
    return results[:top_k]
