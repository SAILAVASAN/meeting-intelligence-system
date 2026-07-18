import React, { useState, useEffect } from 'react';

export default function ActionTracker({ setView, setSelectedMeetingId, onCitationNav }) {
  const [extractions, setExtractions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchExtractions = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('http://localhost:8000/api/action-items');
        if (!response.ok) {
          throw new Error('Failed to fetch action items');
        }
        const data = await response.json();
        setExtractions(data);
      } catch (err) {
        setError(err.message || 'Error loading actions.');
      } finally {
        setLoading(false);
      }
    };
    fetchExtractions();
  }, []);

  if (loading) {
    return (
      <div className="view-container" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="spinner spinner-large"></div>
        <p>Loading decisions and action items tracker...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="view-container">
        <div style={{ padding: '2rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '12px', border: '1px solid rgba(239, 68, 68, 0.2)', textAlign: 'center' }}>
          <h3>Error Loading Action Tracker</h3>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  // Group extractions by meeting_id/meeting_title
  const grouped = {};
  extractions.forEach((e) => {
    const mId = e.meeting_id;
    if (!grouped[mId]) {
      grouped[mId] = {
        meetingId: mId,
        meetingTitle: e.meeting_title || 'Unknown Meeting',
        decisions: [],
        actionItems: []
      };
    }
    if (e.type === 'decision') {
      grouped[mId].decisions.push(e);
    } else {
      grouped[mId].actionItems.push(e);
    }
  });

  const groupedList = Object.values(grouped);

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
  };

  const handleMeetingTitleClick = (meetingId) => {
    setSelectedMeetingId(meetingId);
    setView('detail');
  };

  return (
    <div className="view-container">
      <h2>Decisions & Action Items Tracker</h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '-1rem' }}>
        A consolidated dashboard view of all structured decisions and action items extracted across all uploaded transcripts.
      </p>

      {groupedList.length === 0 ? (
        <div className="table-container" style={{ padding: '4rem 2rem' }}>
          <div className="empty-state">
            <span className="empty-state-icon" style={{ fontSize: '1.5rem', opacity: 0.5 }}>[Empty]</span>
            <h3>No decisions or action items logged yet</h3>
            <p style={{ color: 'var(--text-secondary)' }}>Upload a transcript file, and Gemini will automatically populate this dashboard.</p>
            <button className="btn-submit" onClick={() => setView('upload')} style={{ marginTop: '1rem' }}>
              Upload Transcript
            </button>
          </div>
        </div>
      ) : (
        <div className="action-tracker-grid">
          {groupedList.map((group) => (
            <div key={group.meetingId} className="action-meeting-card">
              <h3 onClick={() => handleMeetingTitleClick(group.meetingId)}>
                {group.meetingTitle}
              </h3>

              <div className="action-card-columns">
                {/* Decisions Column */}
                <div className="action-column">
                  <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--accent-cyan)', letterSpacing: '0.5px', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                    Decisions ({group.decisions.length})
                  </span>
                  {group.decisions.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic', marginTop: '6px' }}>
                      No decisions recorded.
                    </p>
                  ) : (
                    <ul style={{ listStyleType: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {group.decisions.map((d) => (
                        <li 
                          key={d.id} 
                          style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', padding: '12px', borderRadius: '6px', fontSize: '0.85rem' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.75rem' }}>
                            <strong style={{ color: 'var(--text-primary)' }}>{d.speaker || 'General'}</strong>
                            <span 
                              style={{ color: 'var(--accent-blue)', cursor: 'pointer' }}
                              onClick={() => onCitationNav(group.meetingId, d.timestamp)}
                              title="Jump to timeline"
                            >
                              Time: {formatTime(d.timestamp)}
                            </span>
                          </div>
                          <div style={{ color: 'var(--text-secondary)', lineHeight: 1.4 }}>{d.text}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Action Items Column */}
                <div className="action-column">
                  <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--warning-color)', letterSpacing: '0.5px', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                    Action Items ({group.actionItems.length})
                  </span>
                  {group.actionItems.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic', marginTop: '6px' }}>
                      No action items recorded.
                    </p>
                  ) : (
                    <ul style={{ listStyleType: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {group.actionItems.map((a) => (
                        <li 
                          key={a.id} 
                          style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderLeft: '3px solid var(--warning-color)', padding: '12px', borderRadius: '6px', fontSize: '0.85rem' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.75rem' }}>
                            <strong style={{ color: 'var(--warning-color)' }}>Owner: {a.speaker || 'Unassigned'}</strong>
                            <span 
                              style={{ color: 'var(--accent-blue)', cursor: 'pointer' }}
                              onClick={() => onCitationNav(group.meetingId, a.timestamp)}
                              title="Jump to timeline"
                            >
                              Time: {formatTime(a.timestamp)}
                            </span>
                          </div>
                          <div style={{ color: 'var(--text-secondary)', lineHeight: 1.4 }}>{a.text}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
