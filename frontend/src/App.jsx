import React, { useState, useEffect } from 'react';
import './App.css';
import Dashboard from './components/Dashboard';
import UploadMeeting from './components/UploadMeeting';
import MeetingDetail from './components/MeetingDetail';
import ChatInterface from './components/ChatInterface';
import ActionTracker from './components/ActionTracker';
import Settings from './components/Settings';

export default function App() {
  const [view, setView] = useState('dashboard');
  const [apiKey, setApiKey] = useState('');
  const [meetings, setMeetings] = useState([]);
  const [selectedMeetingId, setSelectedMeetingId] = useState(null);
  const [initialScrollTime, setInitialScrollTime] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [backendKeyConfigured, setBackendKeyConfigured] = useState(false);
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
  };

  // Load API Key and meetings on mount
  useEffect(() => {
    const savedKey = localStorage.getItem('gemini_api_key') || '';
    setApiKey(savedKey);
    fetchMeetings();
    checkBackendStatus();
  }, []);

  const checkBackendStatus = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/status');
      if (response.ok) {
        const data = await response.json();
        setBackendKeyConfigured(data.api_key_configured);
      }
    } catch (e) {
      console.error("Error checking backend API status:", e);
    }
  };

  const fetchMeetings = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('http://localhost:8000/api/meetings');
      if (!response.ok) {
        throw new Error('Failed to fetch meetings list.');
      }
      const data = await response.json();
      setMeetings(data);
    } catch (err) {
      console.error(err);
      setError('Could not connect to the backend server. Please verify the backend is running at http://localhost:8000.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteMeeting = async (meetingId) => {
    try {
      const response = await fetch(`http://localhost:8000/api/meetings/${meetingId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        // Refresh
        fetchMeetings();
        if (selectedMeetingId === meetingId) {
          setSelectedMeetingId(null);
          setView('dashboard');
        }
      } else {
        alert('Failed to delete meeting');
      }
    } catch (e) {
      console.error(e);
      alert('Error connecting to backend to delete meeting');
    }
  };

  const handleUploadSuccess = (meetingId) => {
    fetchMeetings();
    if (meetingId) {
      setSelectedMeetingId(meetingId);
      setInitialScrollTime(null);
      setView('detail');
    } else {
      setView('dashboard');
    }
  };

  const handleCitationNav = (meetingId, seconds) => {
    setSelectedMeetingId(meetingId);
    setInitialScrollTime(seconds);
    setView('detail');
  };

  const getHeaderTitle = () => {
    switch (view) {
      case 'dashboard': return 'Dashboard Overview';
      case 'upload': return 'Ingest Transcript';
      case 'detail': return 'Meeting Explorer';
      case 'chat': return 'AI Conversational Assistant';
      case 'tracker': return 'Structured Insights Tracker';
      case 'settings': return 'System Settings';
      default: return 'Meeting Intelligence';
    }
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="logo-section">
          <div className="logo-icon">M</div>
          <span className="logo-text">MeetIntel AI</span>
        </div>

        <ul className="nav-links">
          <li 
            className={`nav-item ${view === 'dashboard' ? 'active' : ''}`}
            onClick={() => setView('dashboard')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8 }}><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>
            <span>Dashboard</span>
          </li>
          <li 
            className={`nav-item ${view === 'upload' ? 'active' : ''}`}
            onClick={() => setView('upload')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8 }}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span>Upload Transcript</span>
          </li>
          <li 
            className={`nav-item ${view === 'chat' ? 'active' : ''}`}
            onClick={() => setView('chat')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8 }}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>Ask AI</span>
          </li>
          <li 
            className={`nav-item ${view === 'tracker' ? 'active' : ''}`}
            onClick={() => setView('tracker')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8 }}><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
            <span>Action Items</span>
          </li>
          <li 
            className={`nav-item ${view === 'settings' ? 'active' : ''}`}
            onClick={() => setView('settings')}
            style={{ marginTop: 'auto' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8 }}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            <span>Settings</span>
          </li>
        </ul>
      </aside>

      {/* Main Panel View */}
      <main className="main-content">
        <header className="app-header">
          <div className="header-title">
            <h1>{getHeaderTitle()}</h1>
          </div>
          
          <div className="header-actions">
            <button className="theme-toggle-btn" onClick={toggleTheme}>
              {theme === 'dark' ? 'Light Theme' : 'Dark Theme'}
            </button>
            {apiKey || backendKeyConfigured ? (
              <div className="api-badge configured" title="Gemini API key is configured.">
                ● Gemini API Active {backendKeyConfigured && !apiKey ? '(Server Key)' : ''}
              </div>
            ) : (
              <div 
                className="api-badge missing" 
                onClick={() => setView('settings')}
                title="Click to configure API Key."
              >
                ● API Key Required
              </div>
            )}
          </div>
        </header>

        {error && view !== 'settings' && meetings.length === 0 && (
          <div style={{ padding: '1rem 2rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', borderBottom: '1px solid rgba(239, 68, 68, 0.2)', color: '#ef4444', fontSize: '0.9rem', fontWeight: 500 }}>
            {error}
          </div>
        )}

        {/* Dynamic Panels */}
        {view === 'dashboard' && (
          <Dashboard 
            meetings={meetings} 
            setView={setView} 
            setSelectedMeetingId={setSelectedMeetingId} 
            onDeleteMeeting={handleDeleteMeeting} 
          />
        )}
        {view === 'upload' && (
          <UploadMeeting 
            apiKey={apiKey || (backendKeyConfigured ? 'SERVER_KEY' : '')} 
            onUploadSuccess={handleUploadSuccess} 
            setView={setView} 
          />
        )}
        {view === 'detail' && selectedMeetingId && (
          <MeetingDetail 
            meetingId={selectedMeetingId} 
            setView={setView}
            initialScrollTime={initialScrollTime}
            clearInitialScrollTime={() => setInitialScrollTime(null)}
          />
        )}
        {view === 'chat' && (
          <ChatInterface 
            meetings={meetings} 
            apiKey={apiKey || (backendKeyConfigured ? 'SERVER_KEY' : '')} 
            setView={setView} 
            setSelectedMeetingId={setSelectedMeetingId} 
            onCitationNav={handleCitationNav} 
          />
        )}
        {view === 'tracker' && (
          <ActionTracker 
            setView={setView} 
            setSelectedMeetingId={setSelectedMeetingId} 
            onCitationNav={handleCitationNav} 
          />
        )}
        {view === 'settings' && (
          <Settings 
            apiKey={apiKey} 
            setApiKey={setApiKey} 
          />
        )}
      </main>
    </div>
  );
}
