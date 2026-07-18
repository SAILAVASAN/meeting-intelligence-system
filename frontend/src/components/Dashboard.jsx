import React from 'react';

export default function Dashboard({ meetings, setView, setSelectedMeetingId, onDeleteMeeting }) {
  // Aggregate stats
  const totalMeetings = meetings.length;
  const totalTurns = meetings.reduce((sum, m) => sum + (m.turn_count || 0), 0);
  const totalDecisions = meetings.reduce((sum, m) => sum + (m.decision_count || 0), 0);
  const totalActions = meetings.reduce((sum, m) => sum + (m.action_count || 0), 0);

  const formatDate = (isoString) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString(undefined, { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const handleRowClick = (meetingId) => {
    setSelectedMeetingId(meetingId);
    setView('detail');
  };

  return (
    <div className="view-container">
      {/* Metrics Row */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>MTG</div>
          <div className="stat-info">
            <span className="stat-value">{totalMeetings}</span>
            <span className="stat-label">Total Meetings</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>TRN</div>
          <div className="stat-info">
            <span className="stat-value">{totalTurns}</span>
            <span className="stat-label">Turns Analyzed</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>DEC</div>
          <div className="stat-info">
            <span className="stat-value">{totalDecisions}</span>
            <span className="stat-label">Decisions Logged</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>ACT</div>
          <div className="stat-info">
            <span className="stat-value">{totalActions}</span>
            <span className="stat-label">Action Items</span>
          </div>
        </div>
      </div>

      {/* Meetings List */}
      <div className="table-container">
        <div className="table-header">
          <h2>Indexed Transcripts</h2>
          <button className="btn-submit" onClick={() => setView('upload')} style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
            + Upload New
          </button>
        </div>

        {meetings.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon" style={{ fontSize: '1.5rem', opacity: 0.5 }}>[Empty]</span>
            <h3>No transcript files uploaded yet</h3>
            <p>Go to the Upload page to ingest your first meeting transcript text file.</p>
            <button className="btn-submit" onClick={() => setView('upload')}>
              Upload Transcript
            </button>
          </div>
        ) : (
          <table className="meetings-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>File Name</th>
                <th>Upload Date</th>
                <th>Dialogue Turns</th>
                <th>Decisions</th>
                <th>Action Items</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map((m) => (
                <tr key={m.id}>
                  <td className="meeting-title-cell" onClick={() => handleRowClick(m.id)}>
                    {m.title}
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{m.filename}</td>
                  <td>{formatDate(m.upload_time)}</td>
                  <td>{m.turn_count}</td>
                  <td>
                    <span className="decision-badge">{m.decision_count}</span>
                  </td>
                  <td>
                    <span className="action-badge">{m.action_count}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button 
                      className="btn-icon" 
                      title="Delete meeting"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Are you sure you want to delete "${m.title}"? This will delete all transcripts, chunks, and extractions.`)) {
                          onDeleteMeeting(m.id);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
