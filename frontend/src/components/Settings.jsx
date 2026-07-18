import React, { useState } from 'react';

export default function Settings({ apiKey, setApiKey }) {
  const [keyInput, setKeyInput] = useState(apiKey || '');
  const [statusMessage, setStatusMessage] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    const cleanKey = keyInput.trim();
    setApiKey(cleanKey);
    localStorage.setItem('gemini_api_key', cleanKey);
    setStatusMessage('Settings saved successfully!');
    setTimeout(() => setStatusMessage(''), 3000);
  };

  return (
    <div className="settings-panel">
      <h2>Gemini API Configuration</h2>
      <p>
        The Meeting Intelligence System uses Google Gemini models for structured text analysis and semantic embedding calculations. Please provide a Gemini API Key.
      </p>
      
      <form onSubmit={handleSave}>
        <div className="form-group">
          <label htmlFor="apiKey">Gemini API Key</label>
          <input
            type="password"
            id="apiKey"
            placeholder="AIzaSy..."
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
          />
        </div>
        
        <button type="submit" className="btn-submit">
          Save Configuration
        </button>
        
        {statusMessage && (
          <div style={{ marginTop: '1rem', color: '#10b981', fontSize: '0.9rem', fontWeight: 600 }}>
            {statusMessage}
          </div>
        )}
      </form>
      
      <div style={{ marginTop: '2rem', borderTop: '1px solid #1e293b', paddingTop: '1.5rem' }}>
        <h4 style={{ marginBottom: '0.5rem', fontSize: '0.9rem', color: '#94a3b8' }}>How to obtain a Gemini API Key:</h4>
        <ol style={{ paddingLeft: '1.2rem', fontSize: '0.8rem', color: '#64748b', lineHeight: 1.6 }}>
          <li>Go to <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer" style={{ color: '#00f2fe', textDecoration: 'none' }}>Google AI Studio</a>.</li>
          <li>Sign in with your Google account.</li>
          <li>Click on <strong>"Get API Key"</strong>.</li>
          <li>Create a new API key and paste it in the field above.</li>
        </ol>
      </div>
    </div>
  );
}
