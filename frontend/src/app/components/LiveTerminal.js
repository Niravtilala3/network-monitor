import { useEffect, useRef, useState } from 'react';

export default function LiveTerminal({ scanId, status }) {
  const [logs, setLogs] = useState('');
  const terminalRef = useRef(null);

  useEffect(() => {
    let interval;
    
    const fetchLogs = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:8000/api/scans/${scanId}/logs`);
        const data = await res.json();
        setLogs(data.logs);
      } catch (err) {
        console.error("Failed to fetch logs:", err);
      }
    };

    fetchLogs(); // Initial fetch

    if (status === 'running') {
      interval = setInterval(fetchLogs, 2000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [scanId, status]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="panel" style={{ padding: '0', background: '#000', border: '1px solid var(--border-bright)', marginBottom: '2rem' }}>
      <div style={{ background: '#050505', padding: '0.75rem 1.5rem', borderBottom: '1px solid var(--border-bright)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 700, letterSpacing: '3px' }}>[ SYS_LOG_STREAM ]</div>
        <div style={{ fontSize: '0.65rem', color: status === 'running' ? 'var(--accent-cyan)' : 'var(--text-muted)', letterSpacing: '1px' }}>
          {status === 'running' ? '● CONNECTION_ACTIVE' : '● STREAM_TERMINATED'}
        </div>
      </div>
      <div 
        ref={terminalRef}
        style={{ 
          height: '220px', 
          overflowY: 'auto', 
          padding: '1.5rem', 
          fontFamily: 'Space Mono, monospace',
          fontSize: '0.8rem',
          color: 'var(--accent-primary)',
          lineHeight: '1.5',
          whiteSpace: 'pre-wrap',
          background: 'rgba(0,0,0,0.4)',
          textShadow: '0 0 5px rgba(0, 255, 65, 0.2)'
        }}
      >
        {logs || '// INITIALIZING_RECEPTOR...\n// LISTENING_FOR_OSINT_PACKETS...'}
        {status === 'running' && <span className="animate-pulse" style={{ background: 'var(--accent-primary)', color: 'var(--bg-dark)', marginLeft: '4px' }}>&nbsp;</span>}
      </div>
    </div>
  );
}
