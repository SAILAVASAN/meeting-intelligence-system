import React, { useState } from 'react';

export default function UploadMeeting({ apiKey, onUploadSuccess, setView }) {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => {
    setDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      const ext = droppedFile.name.toLowerCase();
      if (ext.endsWith('.txt') || ext.endsWith('.pdf')) {
        setFile(droppedFile);
        setError('');
      } else {
        setError('Only plain text transcripts (.txt) or PDF documents (.pdf) are supported.');
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFile = e.target.files[0];
      const ext = selectedFile.name.toLowerCase();
      if (ext.endsWith('.txt') || ext.endsWith('.pdf')) {
        setFile(selectedFile);
        setError('');
      } else {
        setError('Only plain text transcripts (.txt) or PDF documents (.pdf) are supported.');
      }
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    if (!apiKey) {
      setError('Please configure your Gemini API Key in the Settings page before uploading.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:8000/api/meetings/upload', {
        method: 'POST',
        body: formData,
        headers: {
          'Authorization': `Bearer ${apiKey}`
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to upload and parse transcript.');
      }

      const data = await response.json();
      setResult(data);
      onUploadSuccess(); // Refresh meetings list in parent state
    } catch (err) {
      setError(err.message || 'An error occurred during upload.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="view-container">
      <div className="upload-container">
        <h2>Ingest Meeting Transcript</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
          Upload a raw meeting transcript file. The script will parse the timestamps and speaker labels, split it semantically, generate vector embeddings, and run an automated pass to extract decisions and actions.
        </p>

        {/* Drag and Drop Zone */}
        <div
          className={`upload-area ${dragging ? 'dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => document.getElementById('file-input').click()}
        >
          <input
            type="file"
            id="file-input"
            style={{ display: 'none' }}
            accept=".txt,.pdf"
            onChange={handleFileChange}
          />
          <div className="upload-cloud-icon" style={{ fontSize: '1.2rem', padding: '5px 15px', border: '1px solid var(--border-color)', borderRadius: '6px', fontStyle: 'normal' }}>Upload</div>
          <h3>Drag & Drop transcript file (.txt, .pdf) here</h3>
          <p>or click to browse files from your computer</p>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Supported formats: UTF-8 plain text (.txt) or PDF document (.pdf)</span>
        </div>

        {error && (
          <div style={{ padding: '1rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#ef4444', fontSize: '0.9rem' }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Selected File Details */}
        {file && !loading && !result && (
          <div className="file-list">
            <div className="file-info">
              <span style={{ fontWeight: 'bold', fontSize: '0.8rem', color: '#94a3b8' }}>File:</span>
              <div>
                <div className="file-name">{file.name}</div>
                <div className="file-size">{(file.size / 1024).toFixed(1)} KB</div>
              </div>
            </div>
            <button 
              className="btn-icon" 
              onClick={(e) => {
                e.stopPropagation();
                setFile(null);
              }}
              style={{ fontSize: '0.8rem', color: 'var(--danger-color)' }}
            >
              Remove
            </button>
          </div>
        )}

        {/* Action Button */}
        {file && !loading && !result && (
          <button className="btn-submit btn-upload" onClick={handleUpload}>
            Analyze Transcript
          </button>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div className="empty-state" style={{ padding: '2rem 0' }}>
            <div className="spinner spinner-large"></div>
            <h3>Processing Transcript...</h3>
            <p style={{ maxWidth: '350px' }}>
              We are parsing dialogue turns, calculating semantic embeddings, and extracting decisions and actions with Gemini. This may take up to 20-30 seconds.
            </p>
          </div>
        )}

        {/* Success Result Card */}
        {result && (
          <div style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '2rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '0.8rem', color: '#10b981', fontWeight: 'bold', border: '1px solid #10b981', padding: '2px 8px', borderRadius: '4px' }}>SUCCESS</span>
              <h3 style={{ color: '#f1f5f9' }}>Analysis Complete!</h3>
            </div>
            
            <p style={{ fontSize: '0.9rem', color: '#94a3b8' }}>
              Meeting "<strong>{result.title}</strong>" was successfully processed and indexed.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', margin: '1rem 0' }}>
              <div style={{ background: '#0e1327', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#00f2fe' }}>{result.turns_count}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Dialogue Turns</div>
              </div>
              <div style={{ background: '#0e1327', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#00f2fe' }}>{result.chunks_count}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Search Chunks</div>
              </div>
              <div style={{ background: '#0e1327', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#10b981' }}>{result.decisions_count}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Decisions Extracted</div>
              </div>
              <div style={{ background: '#0e1327', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#f59e0b' }}>{result.action_items_count}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Action Items Extracted</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
              <button 
                className="btn-submit" 
                onClick={() => setView('dashboard')}
                style={{ flex: 1 }}
              >
                Go to Dashboard
              </button>
              <button 
                className="btn-submit" 
                onClick={() => onUploadSuccess(result.meeting_id)}
                style={{ flex: 1, background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', boxShadow: 'none' }}
              >
                View Timeline
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
