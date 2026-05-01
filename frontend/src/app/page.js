'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import LiveTerminal from './components/LiveTerminal';

export default function Dashboard() {
  const PROFILES = {
    quick: '-T4 -F -sV --open -Pn',
    vuln: '-T4 -sV --script vuln -F --open -Pn',
    deep: '-T4 -sV -sC -p 1-10000 --open -Pn',
    custom: ''
  };

  const [scans, setScans] = useState([]);
  const [target, setTarget] = useState('');
  const [scanType, setScanType] = useState('quick');
  const [customParams, setCustomParams] = useState(PROFILES['quick']);
  const [loading, setLoading] = useState(false);

  const fetchScans = async () => {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/scans');
      const data = await res.json();
      setScans(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchNetworkRange = async () => {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/network/range');
      const data = await res.json();
      if (data && data.range) {
        setTarget(data.range);
      }
    } catch (e) {
      console.error('Failed to auto-detect local IP range:', e);
    }
  };

  useEffect(() => {
    fetchScans();
    fetchNetworkRange();
    const interval = setInterval(fetchScans, 5000);
    return () => clearInterval(interval);
  }, []);


  const handleScanTypeChange = (e) => {
    const selected = e.target.value;
    setScanType(selected);
    setCustomParams(PROFILES[selected]);
  };

  const startScan = async (e) => {
    e.preventDefault();
    if (!target) return;
    setLoading(true);
    try {
      await fetch('http://127.0.0.1:8000/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target,
          scan_type: scanType,
          custom_params: customParams || undefined
        })
      });
      setTarget('');
      // Reset customParams to whatever the current profile is
      setCustomParams(PROFILES[scanType]);
      fetchScans();

    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };



  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '2rem' }}>
        <div>
          <h1>Network Scans</h1>
          <p style={{ color: 'var(--text-muted)' }}>Monitor and discover live hosts and vulnerabilities across your infrastructure.</p>
        </div>
      </div>

      <div className="grid grid-cols-3">
        <div className="panel" style={{ gridColumn: 'span 1' }}>
          <h3 style={{ marginBottom: '1.5rem', color: 'var(--accent-primary)' }}>Launch Scan</h3>
          <form onSubmit={startScan} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Target IP or Subnet</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. 192.168.1.0/24 or 10.0.0.1"
                value={target}
                onChange={e => setTarget(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Scan Profile</label>
              <select
                className="input"
                value={scanType}
                onChange={handleScanTypeChange}
              >
                <option value="quick">Quick Scan (Fast, no scripts)</option>
                <option value="vuln">Vulnerability Scan (Runs CVE scripts)</option>
                <option value="deep">Deep Scan (All ports, slow)</option>
                <option value="custom">Custom Scan / Advanced Mode</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', border: '1px solid var(--border-color)', padding: '1rem', borderRadius: '8px', background: 'rgba(255,255,255,0.02)' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Preset Parameter Combos</label>
                <select
                  className="input"
                  onChange={e => {
                    setCustomParams(e.target.value);
                    setScanType('custom');
                  }}
                  value={Object.values(PROFILES).includes(customParams) ? Object.keys(PROFILES).find(k => PROFILES[k] === customParams) : ""}
                >
                  <option value="" disabled>-- Select a Preset (Optional) --</option>
                  <option value="-sT -T4 -Pn">Standard TCP Connect Scan (-sT -T4 -Pn) [No Root]</option>
                  <option value="-sV -F --open -Pn">Fast Service Version Scan (-sV -F -Pn) [No Root]</option>
                  <option value="-sS -T4 -Pn">Stealth SYN Scan (-sS -T4 -Pn) [Requires Root]</option>
                  <option value="-A -T4 -Pn">Aggressive Scan (-A -T4 -Pn) [Requires Root]</option>
                  <option value="-O -sV -T4 -Pn">OS & Version Detection (-O -sV -Pn) [Requires Root]</option>
                  <option value="-sU -T4 -Pn">UDP Scan (-sU -T4 -Pn) [Requires Root]</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Nmap Arguments</label>
                <input
                  type="text"
                  className="input mono"
                  placeholder="e.g. -sT -p 80,443"
                  value={customParams}
                  onChange={e => setCustomParams(e.target.value)}
                  required
                />
                <div style={{
                  marginTop: '0.75rem',
                  fontSize: '0.75rem',
                  color: '#f59e0b',
                  background: 'rgba(245, 158, 11, 0.1)',
                  border: '1px solid rgba(245, 158, 11, 0.2)',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem'
                }}>
                  <strong>⚠️ Privilege Notice:</strong>
                  <span>Flags like <code>-sS</code>, <code>-O</code>, and <code>-sU</code> require root/sudo permissions. Use <code>-sT</code> (TCP Connect) for regular, permission-free execution.</span>
                </div>
              </div>

            </div>


            <button type="submit" className="btn" disabled={loading} style={{ marginTop: '0.5rem', justifyContent: 'center' }}>
              {loading ? 'Starting...' : 'Execute Scan'}
            </button>
          </form>
        </div>

        <div className="panel" style={{ gridColumn: 'span 2' }}>
          <h3 style={{ marginBottom: '1.5rem' }}>Recent Scans</h3>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Target</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Time</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {scans.length === 0 ? (
                  <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No scans initiated yet.</td></tr>
                ) : scans.map(scan => (
                  <tr key={scan.id}>
                    <td className="mono">#{scan.id}</td>
                    <td className="mono" style={{ color: 'var(--text-main)' }}>{scan.target}</td>
                    <td style={{ textTransform: 'uppercase', fontSize: '0.8rem' }}>{scan.scan_type}</td>
                    <td>
                      <span className={`badge ${scan.status}`}>
                        {scan.status}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      {new Date(scan.started_at).toLocaleString()}
                    </td>
                    <td>
                      <Link href={`/scans/${scan.id}`} style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 600, fontSize: '0.9rem' }}>
                        View Details →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {scans.length > 0 && (
        <div style={{ marginBottom: '2rem' }}>
          <LiveTerminal 
            scanId={scans.find(s => s.status === 'running')?.id || scans[0].id} 
            status={scans.find(s => s.status === 'running')?.status || scans[0].status} 
          />
        </div>
      )}
    </div>
  );
}
