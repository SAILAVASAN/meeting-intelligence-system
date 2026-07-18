import unittest
import numpy as np
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

import db
import rag

class TestMeetingIntelligenceBackend(unittest.TestCase):
    
    def setUp(self):
        db.init_db()
        
    def test_parse_transcript(self):
        sample_transcript = """
        [00:01:10] Alice: Hello everyone, let's start the API design discussion.
        [00:01:25] Bob: I recommend we use standard JSON for our payloads.
        Multi-line comment here.
        [00:02:00] Alice: Perfect, that's decided. Let's assign the schema task to Charlie.
        """
        turns = rag.parse_transcript(sample_transcript)
        self.assertEqual(len(turns), 3)
        self.assertEqual(turns[0]['speaker'], "Alice")
        self.assertEqual(turns[0]['timestamp'], 70)
        self.assertEqual(turns[1]['speaker'], "Bob")
        self.assertTrue("Multi-line comment here" in turns[1]['text'])
        self.assertEqual(turns[2]['speaker'], "Alice")
        self.assertEqual(turns[2]['timestamp'], 120)
        
    def test_chunk_turns(self):
        turns = [
            {"turn_index": 0, "speaker": "Alice", "timestamp": 10, "text": "Turn 1"},
            {"turn_index": 1, "speaker": "Bob", "timestamp": 20, "text": "Turn 2"},
            {"turn_index": 2, "speaker": "Charlie", "timestamp": 30, "text": "Turn 3"},
            {"turn_index": 3, "speaker": "Alice", "timestamp": 40, "text": "Turn 4"},
            {"turn_index": 4, "speaker": "Bob", "timestamp": 50, "text": "Turn 5"},
        ]
        
        chunks = rag.chunk_turns(turns, chunk_size=3, overlap=1)
        self.assertTrue(len(chunks) >= 2)
        self.assertEqual(chunks[0]['start_turn_index'], 0)
        self.assertEqual(chunks[0]['end_turn_index'], 2)
        self.assertEqual(chunks[1]['start_turn_index'], 2)
        self.assertEqual(chunks[1]['end_turn_index'], 4)
        
    def test_db_operations_and_vector_search(self):
        mock_filename = "test_meeting.txt"
        mock_title = "API Schema Alignment"
        mock_summary = "A test meeting about schema alignment."
        
        turns = [
            {"turn_index": 0, "speaker": "Alice", "timestamp": 60, "text": "Let's align on JSON schemas."},
            {"turn_index": 1, "speaker": "Bob", "timestamp": 90, "text": "Sounds good. We should deploy it on Friday."}
        ]
        
        # Two mock 3072-dim embeddings (orthogonal vectors)
        emb1 = [1.0 if i % 2 == 0 else 0.0 for i in range(3072)]
        emb2 = [0.0 if i % 2 == 0 else 1.0 for i in range(3072)]
        
        chunks = [
            {"chunk_index": 0, "start_turn_index": 0, "end_turn_index": 0, "text": "[00:01:00] Alice: Let's align on JSON schemas.", "embedding": emb1},
            {"chunk_index": 1, "start_turn_index": 1, "end_turn_index": 1, "text": "[00:01:30] Bob: Sounds good. We should deploy it on Friday.", "embedding": emb2}
        ]
        
        extractions = [
            {"type": "decision", "text": "Use JSON schemas", "speaker": "Alice", "timestamp": 60, "turn_index": 0},
            {"type": "action_item", "text": "Deploy schema on Friday", "speaker": "Bob", "timestamp": 90, "turn_index": 1}
        ]
        
        meeting_id = db.save_meeting(mock_filename, mock_title, turns, chunks, extractions, mock_summary)
        self.assertIsNotNone(meeting_id)
        
        meetings = db.get_meetings()
        self.assertTrue(len(meetings) > 0)
        
        details = db.get_meeting_details(meeting_id)
        self.assertEqual(details['metadata']['title'], mock_title)
        self.assertEqual(len(details['turns']), 2)
        self.assertEqual(len(details['extractions']), 2)
        
        db_chunks = db.get_all_chunks(meeting_id)
        self.assertEqual(len(db_chunks), 2)
        self.assertEqual(len(db_chunks[0]['embedding']), 3072)
        
        query_vec = [0.1 if i % 2 == 0 else 0.9 for i in range(3072)]
        top_chunks = rag.vector_search(query_vec, db_chunks, top_k=1)
        self.assertEqual(len(top_chunks), 1)
        self.assertEqual(top_chunks[0]['chunk_index'], 1)
        self.assertTrue(top_chunks[0]['similarity'] > 0.8)
        
        success = db.delete_meeting(meeting_id)
        self.assertTrue(success)
        self.assertIsNone(db.get_meeting_details(meeting_id))

if __name__ == '__main__':
    unittest.main()
