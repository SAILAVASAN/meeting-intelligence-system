# MeetIntel AI - Meeting Intelligence System

A fullstack web application to upload meeting transcripts and query them using Retrieval-Augmented Generation (RAG). It extracts summaries, decisions, and action items from conversations and lets you ask questions with clickable citations.

## Features
- Ingestion: Supports transcript files in text (.txt) and PDF (.pdf) formats.
- Custom Dialogue Chunking: Groups speaker turns in sliding windows to preserve context boundaries.
- Embeddings: Uses gemini-embedding-2 (3072 dimensions).
- Local Vector Search: Computes cosine similarity in-memory using NumPy and SQLite3.
- Conversational Q&A: Uses gemini-3.5-flash with citation tags linking back to the transcript timeline.
- Insights Tracker: Extracts decisions and tasks automatically via structured JSON.
- Themes: Custom light and dark themes using CSS variables.

## Tech Stack
- Frontend: React, Vite, CSS
- Backend: Python, FastAPI, Uvicorn, SQLite3, NumPy, pypdf
- LLM / Embeddings: Google Gemini API (gemini-3.5-flash and gemini-embedding-2)

## Setup

### Prerequisites
- Python 3.12+
- Node.js (v24 or similar)
- Gemini API Key

### Configuration
Create a `.env` file in the `backend/` directory:
```env
GEMINI_API_KEY=your_key_here
```
Or set the API key in the frontend Settings page.

### Running the Application
Launch both components using the provided batch files in the root directory:
- Run `.\run_backend.bat` to start the FastAPI server on `http://localhost:8000`.
- Run `.\run_frontend.bat` to start the Vite dev server on `http://localhost:5173`.

## Architecture Overview
```
Upload Transcript (.txt / .pdf) 
   -> Extract Text 
   -> Group by Speaker Turns (size 3, overlap 1)
   -> Generate Embeddings (gemini-embedding-2)
   -> Store in SQLite (blob serialization)

User Chat Query 
   -> Pre-filter chunks by speaker/meeting
   -> Embed Query 
   -> Vector similarity match (NumPy Cosine)
   -> Expand match context (retrieve 2 turns before/after from SQLite)
   -> LLM Answer Generation (gemini-3.5-flash)
```

## RAG & Retrieval Choices
- Chunking: Grouping by 3 speaker turns with 1-turn overlap (child chunks). This preserves exact conversational dialogue boundaries.
- Expansion: When a chunk matches, it pulls surrounding turns (parent context) from SQLite to feed the LLM with conversational context, marking target matched turns with an asterisk.
- Embeddings: gemini-embedding-2 (3072 dimensions) for high semantic capacity.
- Vector Storage: SQLite storing NumPy float32 float bytes, matching queries locally. Avoids HNswlib/Chroma compiler issues on Windows systems.
- LLM: gemini-3.5-flash with JSON output schemas for structured extractions.
- Guardrails: Similarity score cutoff threshold (0.15), direct greeting interceptor, and filter isolation bounds.

## Scalability and Production Steps
- Database: Swap local SQLite with PostgreSQL and the pgvector extension.
- Background Tasks: Implement Celery/Redis for ingestion, parsing, and embedding generation.
- Deploy: Containerize using Docker and deploy services on AWS Fargate or Google Cloud Run.
- Monitoring: Log API latencies and token usage to Datadog or Prometheus.

## Engineering Choices & Skip List
- Tests: Included unittest in backend/test_backend.py to verify chunks, regex parses, and similarity matrices.
- Direct REST Calls: Used standard Python httpx instead of the official SDK to keep dependencies lightweight.
- Skipped: Frontend e2e testing (Playwright), auth systems (JWT/Auth0), and rate-limiting were excluded due to local-only scope.

## AI Development Process
- Used AI tool for scaffolding components, quick CSS variables layouts, and refactoring dimension scaling.
- Do: Run local tests on all code suggestions, review DB schemas and API calls.
- Don't: Accept massive config scripts or database migrations without verification.

## Future Plans
- Ingest audio recordings using Whisper or Gemini multimodal upload.
- WebSocket stream support for live transcription.
- Hybrid keyword + vector indexing.
- Jira / Slack action items syncing.
