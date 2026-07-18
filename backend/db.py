import sqlite3
import os
import json
import numpy as np

DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "meetings.db")

def get_db_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Meetings Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS meetings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename TEXT NOT NULL,
        title TEXT NOT NULL,
        upload_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        summary TEXT
    )
    """)
    
    # 2. Speaker Turns Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS turns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id INTEGER NOT NULL,
        turn_index INTEGER NOT NULL,
        speaker TEXT NOT NULL,
        timestamp INTEGER NOT NULL, -- in seconds from start
        text TEXT NOT NULL,
        FOREIGN KEY (meeting_id) REFERENCES meetings (id) ON DELETE CASCADE
    )
    """)
    
    # 3. Chunks Table (for semantic search)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id INTEGER NOT NULL,
        chunk_index INTEGER NOT NULL,
        start_turn_index INTEGER NOT NULL,
        end_turn_index INTEGER NOT NULL,
        text TEXT NOT NULL,
        embedding BLOB NOT NULL, -- serialized numpy array of float32
        FOREIGN KEY (meeting_id) REFERENCES meetings (id) ON DELETE CASCADE
    )
    """)
    
    # 4. Extractions Table (decisions and action items)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS extractions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id INTEGER NOT NULL,
        type TEXT NOT NULL, -- 'decision' or 'action_item'
        text TEXT NOT NULL,
        speaker TEXT, -- responsible party or main speaker
        timestamp INTEGER, -- timestamp in seconds
        turn_index INTEGER,
        FOREIGN KEY (meeting_id) REFERENCES meetings (id) ON DELETE CASCADE
    )
    """)
    
    # Create indexes for optimized lookup
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_turns_meeting_index ON turns(meeting_id, turn_index)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_chunks_meeting ON chunks(meeting_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_extractions_meeting ON extractions(meeting_id)")
    
    conn.commit()
    conn.close()

def save_meeting(filename, title, turns_list, chunks_list, extractions_list, summary=""):
    """
    Saves parsed meeting, raw turns, chunks with embeddings, and extractions to the DB.
    - turns_list: list of dicts: {'turn_index': int, 'speaker': str, 'timestamp': int, 'text': str}
    - chunks_list: list of dicts: {'chunk_index': int, 'start_turn_index': int, 'end_turn_index': int, 'text': str, 'embedding': list[float]}
    - extractions_list: list of dicts: {'type': str, 'text': str, 'speaker': str, 'timestamp': int, 'turn_index': int}
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Insert meeting
        cursor.execute(
            "INSERT INTO meetings (filename, title, summary) VALUES (?, ?, ?)",
            (filename, title, summary)
        )
        meeting_id = cursor.lastrowid
        
        # Insert turns
        for t in turns_list:
            cursor.execute(
                "INSERT INTO turns (meeting_id, turn_index, speaker, timestamp, text) VALUES (?, ?, ?, ?, ?)",
                (meeting_id, t['turn_index'], t['speaker'], t['timestamp'], t['text'])
            )
            
        # Insert chunks with serialized numpy embeddings
        for c in chunks_list:
            emb_bytes = np.array(c['embedding'], dtype=np.float32).tobytes()
            cursor.execute(
                "INSERT INTO chunks (meeting_id, chunk_index, start_turn_index, end_turn_index, text, embedding) VALUES (?, ?, ?, ?, ?, ?)",
                (meeting_id, c['chunk_index'], c['start_turn_index'], c['end_turn_index'], c['text'], emb_bytes)
            )
            
        # Insert extractions
        for e in extractions_list:
            cursor.execute(
                "INSERT INTO extractions (meeting_id, type, text, speaker, timestamp, turn_index) VALUES (?, ?, ?, ?, ?, ?)",
                (meeting_id, e['type'], e['text'], e.get('speaker'), e.get('timestamp'), e.get('turn_index'))
            )
            
        conn.commit()
        return meeting_id
    except Exception as ex:
        conn.rollback()
        raise ex
    finally:
        conn.close()

def get_meetings():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT m.id, m.filename, m.title, m.upload_time, m.summary,
               (SELECT COUNT(*) FROM turns WHERE meeting_id = m.id) as turn_count,
               (SELECT COUNT(*) FROM extractions WHERE meeting_id = m.id AND type='action_item') as action_count,
               (SELECT COUNT(*) FROM extractions WHERE meeting_id = m.id AND type='decision') as decision_count
        FROM meetings m
        ORDER BY m.upload_time DESC
    """)
    rows = cursor.fetchall()
    meetings = []
    for r in rows:
        meetings.append(dict(r))
    conn.close()
    return meetings

def get_meeting_details(meeting_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Meeting metadata
    cursor.execute("SELECT * FROM meetings WHERE id = ?", (meeting_id,))
    meeting_row = cursor.fetchone()
    if not meeting_row:
        conn.close()
        return None
    meeting = dict(meeting_row)
    
    # Turns
    cursor.execute("SELECT * FROM turns WHERE meeting_id = ? ORDER BY turn_index ASC", (meeting_id,))
    turns = [dict(r) for r in cursor.fetchall()]
    
    # Extractions
    cursor.execute("SELECT * FROM extractions WHERE meeting_id = ?", (meeting_id,))
    extractions = [dict(r) for r in cursor.fetchall()]
    
    conn.close()
    
    return {
        "metadata": meeting,
        "turns": turns,
        "extractions": extractions
    }

def delete_meeting(meeting_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("DELETE FROM meetings WHERE id = ?", (meeting_id,))
        conn.commit()
        return True
    except Exception as ex:
        conn.rollback()
        raise ex
    finally:
        conn.close()

def get_all_chunks(meeting_id=None):
    """
    Returns all chunks, optionally filtered by meeting_id.
    Embeddings are deserialized back into list of floats.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    if meeting_id is not None:
        cursor.execute("SELECT * FROM chunks WHERE meeting_id = ?", (meeting_id,))
    else:
        cursor.execute("SELECT * FROM chunks")
    
    rows = cursor.fetchall()
    chunks = []
    for r in rows:
        c = dict(r)
        # Deserialize numpy array from bytes
        emb_arr = np.frombuffer(c['embedding'], dtype=np.float32)
        c['embedding'] = emb_arr.tolist()
        chunks.append(c)
        
    conn.close()
    return chunks

def get_all_extractions():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT e.*, m.title as meeting_title 
        FROM extractions e 
        JOIN meetings m ON e.meeting_id = m.id
        ORDER BY m.upload_time DESC, e.id ASC
    """)
    rows = cursor.fetchall()
    extractions = [dict(r) for r in rows]
    conn.close()
    return extractions

def get_turns_in_range(meeting_id, start_idx, end_idx):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT turn_index, speaker, timestamp, text FROM turns 
        WHERE meeting_id = ? AND turn_index >= ? AND turn_index <= ?
        ORDER BY turn_index ASC
    """, (meeting_id, start_idx, end_idx))
    rows = cursor.fetchall()
    turns = [dict(r) for r in rows]
    conn.close()
    return turns

# Initialize database on import
init_db()
