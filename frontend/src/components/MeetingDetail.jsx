import React, { useState, useEffect, useRef } from 'react';

export default function MeetingDetail({ meetingId, setView, initialScrollTime, clearInitialScrollTime }) {
  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSpeaker, setSelectedSpeaker] = useState('All');
  const [highlightedTurnId, setHighlightedTurnId] = useState(null);
  
  const timelineRef = useRef(null);

  useEffect(() => {
    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`http://localhost:8000/api/meetings/${meetingId}`);
        if (!response.ok) {
          throw new Error('Failed to fetch meeting details');
        }
        const data = await response.json();
        setMeeting(data);
      } catch (err) {
        setError(err.message || 'Error loading details.');
      } finally {
        setLoading(false);
      }
    };

    if (meetingId) {
      fetchDetails();
    }
  }, [meetingId]);

  if (loading) {
    return (
      <div className="view-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="spinner spinner-large"></div>
        <p>Loading transcript timeline...</p>
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <div className="view-container">
        <div style={{ padding: '2rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '12px', border: '1px solid rgba(239, 68, 68, 0.2)', textAlign: 'center' }}>
          <h3>Error Loading Meeting</h3>
          <p>{error || 'The meeting could not be loaded.'}</p>
          <button className="btn-submit" onClick={() => setView('dashboard')} style={{ marginTop: '1rem' }}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const { metadata, turns, extractions } = meeting;

  // Extract unique speakers list for filters
  const speakers = ['All', ...new Set(turns.map(t => t.speaker))];

  // Helper to format seconds back to timestamp
  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
  };

  // Filtered turns
  const filteredTurns = selectedSpeaker === 'All' 
    ? turns 
    : turns.filter(t => t.speaker === selectedSpeaker);

  // Scroll to and highlight turn
  const handleScrollToTime = (targetSeconds) => {
    // Find closest turn index matching the timestamp
    let closestTurn = null;
    let minDiff = Infinity;
    
    turns.forEach((t) => {
      const diff = Math.abs(t.timestamp - targetSeconds);
      if (diff < minDiff) {
        minDiff = diff;
        closestTurn = t;
      }
    });

    if (closestTurn) {
      // Clear speaker filter to make sure the target turn is visible
      setSelectedSpeaker('All');
      
      // Delay slightly to allow filter rendering
      setTimeout(() => {
        const turnElement = document.getElementById(`turn-${closestTurn.turn_index}`);
        if (turnElement) {
          turnElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setHighlightedTurnId(closestTurn.turn_index);
          
          // Clear highlight after 3 seconds
          setTimeout(() => {
            setHighlightedTurnId(null);
          }, 3000);
        }
      }, 100);
    }
  };

  useEffect(() => {
    if (meeting && initialScrollTime !== null && initialScrollTime !== undefined) {
      handleScrollToTime(initialScrollTime);
      if (clearInitialScrollTime) {
        clearInitialScrollTime();
      }
    }
  }, [meeting, initialScrollTime]);

  return (
    <div className="view-container" style={{ paddingBottom: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <div>
          <button 
            style={{ background: 'none', border: 'none', color: '#00f2fe', cursor: 'pointer', fontSize: '0.9rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setView('dashboard')}
          >
            &lt; Back to Dashboard
          </button>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700 }}>{metadata.title}</h2>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>File: {metadata.filename}</span>
        </div>
      </div>

      <div className="meeting-detail-grid">
        {/* Left Column: Timed Transcript Timeline */}
        <div className="transcript-pane">
          <div className="pane-header">
            <h2>Transcript Timeline</h2>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
              Showing {filteredTurns.length} of {turns.length} turns
            </span>
          </div>
          
          {/* Speaker Quick Filters */}
          <div className="speaker-filters">
            {speakers.map((s) => (
              <span
                key={s}
                className={`speaker-pill ${selectedSpeaker === s ? 'active' : ''}`}
                onClick={() => setSelectedSpeaker(s)}
              >
                {s}
              </span>
            ))}
          </div>

          <div className="timeline-container" ref={timelineRef}>
            {filteredTurns.map((t) => (
              <div 
                key={t.id} 
                id={`turn-${t.turn_index}`}
                className={`timeline-turn ${highlightedTurnId === t.turn_index ? 'highlighted' : ''}`}
              >
                <div className="turn-meta">
                  <span className="turn-time">{formatTime(t.timestamp)}</span>
                  <span className="turn-speaker" title={t.speaker}>{t.speaker}</span>
                </div>
                <div className="turn-content">
                  <p>{t.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: AI Extraction Insights Pane */}
        <div className="insight-pane">
          {/* Executive Summary Card */}
          <div className="summary-card">
            <h3>AI Summary</h3>
            <p className="summary-text">
              {metadata.summary || "No executive summary available for this meeting."}
            </p>
          </div>

          {/* Decisions Card */}
          <div className="extractions-card">
            <h3>Decisions Made</h3>
            {extractions.filter(e => e.type === 'decision').length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No decisions were extracted.</p>
            ) : (
              extractions
                .filter(e => e.type === 'decision')
                .map((e) => (
                  <div key={e.id} className="extraction-item">
                    <div className="extraction-header">
                      <span className="extraction-speaker">{e.speaker || "General"}</span>
                      <span 
                        className="extraction-time" 
                        onClick={() => handleScrollToTime(e.timestamp)}
                        title="Jump to timeline turn"
                      >
                        Time: {formatTime(e.timestamp)}
                      </span>
                    </div>
                    <div className="extraction-text">{e.text}</div>
                  </div>
                ))
            )}
          </div>

          {/* Action Items Card */}
          <div className="extractions-card">
            <h3>Action Items</h3>
            {extractions.filter(e => e.type === 'action_item').length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No action items were extracted.</p>
            ) : (
              extractions
                .filter(e => e.type === 'action_item')
                .map((e) => (
                  <div key={e.id} className="extraction-item" style={{ borderLeft: '3px solid #f59e0b' }}>
                    <div className="extraction-header">
                      <span className="extraction-speaker" style={{ color: '#f59e0b' }}>
                        Owner: {e.speaker || "Unassigned"}
                      </span>
                      <span 
                        className="extraction-time" 
                        onClick={() => handleScrollToTime(e.timestamp)}
                        title="Jump to timeline turn"
                      >
                        Time: {formatTime(e.timestamp)}
                      </span>
                    </div>
                    <div className="extraction-text">{e.text}</div>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
