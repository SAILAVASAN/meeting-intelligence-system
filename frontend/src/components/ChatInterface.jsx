import React, { useState, useEffect, useRef } from 'react';

export default function ChatInterface({ meetings, apiKey, setView, setSelectedMeetingId, onCitationNav }) {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Hello! Ask me anything about your meeting discussions. For example: 'What did the team decide about the API release?' or 'Who is responsible for the QA testing?'",
      sources: []
    }
  ]);
  const [selectedMeetingId, setFilterMeetingId] = useState('');
  const [selectedSpeaker, setFilterSpeaker] = useState('');
  const [availableSpeakers, setAvailableSpeakers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const messagesEndRef = useRef(null);

  // Load speakers when selected meeting changes
  useEffect(() => {
    if (selectedMeetingId) {
      const fetchMeetingSpeakers = async () => {
        try {
          const response = await fetch(`http://localhost:8000/api/meetings/${selectedMeetingId}`);
          if (response.ok) {
            const data = await response.json();
            const uniqueSpeakers = [...new Set(data.turns.map(t => t.speaker))];
            setAvailableSpeakers(uniqueSpeakers);
          }
        } catch (e) {
          console.error("Error loading meeting speakers:", e);
        }
      };
      fetchMeetingSpeakers();
    } else {
      // Gather unique speakers across ALL meetings if possible
      setAvailableSpeakers([]);
      setFilterSpeaker('');
    }
  }, [selectedMeetingId]);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    if (!apiKey) {
      setError('Please configure your Gemini API Key in Settings first.');
      return;
    }

    const userMsg = query.trim();
    setQuery('');
    setError('');
    
    // Add user message to UI
    setMessages(prev => [...prev, { role: 'user', text: userMsg, sources: [] }]);
    setLoading(true);

    try {
      const response = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          query: userMsg,
          meeting_id: selectedMeetingId ? parseInt(selectedMeetingId) : null,
          speaker: selectedSpeaker || null,
          top_k: 5
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to search meeting logs.');
      }

      const data = await response.json();
      setMessages(prev => [...prev, { role: 'assistant', text: data.answer, sources: data.sources }]);
    } catch (err) {
      setError(err.message || 'Error occurred while querying the assistant.');
    } finally {
      setLoading(false);
    }
  };

  // Helper to convert time string (HH:MM:SS or MM:SS) to seconds
  const parseTimeToSeconds = (tStr) => {
    try {
      const parts = tStr.split(':').map(Number);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return 0;
    } catch {
      return 0;
    }
  };

  // Click handler for citation node
  const handleCitationClick = (speakerName, timeStr, sources) => {
    const timeSecs = parseTimeToSeconds(timeStr);
    
    // Try to find which meeting this citation came from
    // We check the matching retrieved source chunks
    const normalizedSpeaker = speakerName.toLowerCase().trim();
    const matchedSource = sources.find(src => {
      const textLower = src.text.toLowerCase();
      return textLower.includes(normalizedSpeaker) && textLower.includes(timeStr);
    });

    if (matchedSource) {
      onCitationNav(matchedSource.meeting_id, timeSecs);
    } else if (selectedMeetingId) {
      // Fallback: use current meeting filter
      onCitationNav(parseInt(selectedMeetingId), timeSecs);
    } else if (sources.length > 0) {
      // Fallback: use the first source meeting id
      onCitationNav(sources[0].meeting_id, timeSecs);
    }
  };

  // Regex parser to replace "[Speaker @ Timestamp]" with clickable React nodes
  const renderMessageText = (text, sources) => {
    // Regex matches patterns like: [Priya @ 00:03:12] or [Tom @ 03:20]
    const citationRegex = /\[([^@\]]+)\s*@\s*(\d{1,2}:\d{2}(?::\d{2})?)\]/g;
    
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = citationRegex.exec(text)) !== null) {
      const matchIndex = match.index;
      // Push leading text
      if (matchIndex > lastIndex) {
        parts.push(text.substring(lastIndex, matchIndex));
      }

      const fullMatch = match[0];
      const speakerName = match[1];
      const timeStr = match[2];

      parts.push(
        <span 
          key={matchIndex} 
          className="citation-node"
          onClick={() => handleCitationClick(speakerName, timeStr, sources)}
          title={`Click to jump to this turn in ${speakerName}'s transcript`}
        >
          {speakerName} @ {timeStr}
        </span>
      );

      lastIndex = citationRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  return (
    <div className="view-container" style={{ padding: 0 }}>
      <div className="chat-view-container">
        {/* Left pane: Query Scope Filters */}
        <div className="chat-filters-pane">
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>Query Context</h3>
          
          <div className="filter-section">
            <label htmlFor="meeting-select">Select Meeting</label>
            <select 
              id="meeting-select" 
              className="filter-select"
              value={selectedMeetingId}
              onChange={(e) => setFilterMeetingId(e.target.value)}
            >
              <option value="">Query Across All Meetings</option>
              {meetings.map(m => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
          </div>

          {selectedMeetingId && availableSpeakers.length > 0 && (
            <div className="filter-section">
              <label htmlFor="speaker-select">Filter by Speaker</label>
              <select 
                id="speaker-select" 
                className="filter-select"
                value={selectedSpeaker}
                onChange={(e) => setFilterSpeaker(e.target.value)}
              >
                <option value="">Any Speaker</option>
                {availableSpeakers.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ marginTop: 'auto', background: 'var(--bg-primary)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#00f2fe', display: 'block', marginBottom: '4px' }}>RAG ENGINE ACTIVE</span>
            <p style={{ fontSize: '0.7rem', color: '#64748b', lineHeight: 1.4 }}>
              Queries use cosine similarity matching over semantic speaker turn chunks. LLM response is strictly constrained to the retrieved context chunks and cites sources with clickable tags.
            </p>
          </div>
        </div>

        {/* Right pane: Chat Workspace */}
        <div className="chat-workspace">
          <div className="messages-list">
            {messages.map((msg, idx) => (
              <div key={idx} className={`chat-message ${msg.role === 'user' ? 'user' : 'assistant'}`}>
                <div className="message-avatar">
                  {msg.role === 'user' ? 'U' : 'AI'}
                </div>
                <div className="message-bubble">
                  {msg.role === 'user' ? msg.text : renderMessageText(msg.text, msg.sources)}
                  
                  {/* Sources display */}
                  {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                    <div style={{ marginTop: '0.8rem', paddingTop: '0.6rem', borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: '0.75rem', color: '#64748b' }}>
                      <span style={{ fontWeight: 'bold', color: '#94a3b8' }}>Retrieved Contexts:</span>
                      <ul style={{ paddingLeft: '1.2rem', marginTop: '4px', listStyleType: 'square' }}>
                        {msg.sources.map((src, sIdx) => (
                          <li key={sIdx} style={{ marginBottom: '2px' }}>
                            <strong>{src.meeting_title}</strong> (similarity: {(src.similarity * 100).toFixed(0)}%)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {loading && (
              <div className="chat-message assistant">
                <div className="message-avatar">AI</div>
                <div className="message-bubble" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div className="spinner"></div>
                  <span>Searching transcript database...</span>
                </div>
              </div>
            )}

            {error && (
              <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#ef4444', fontSize: '0.85rem', alignSelf: 'center', maxWidth: '80%' }}>
                <strong>Error:</strong> {error}
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <form className="chat-input-container" onSubmit={handleSend}>
            <input
              type="text"
              placeholder="Ask a question about the transcripts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={loading}
            />
            <button type="submit" className="btn-send" disabled={loading || !query.trim()}>
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
