import './globals.css';

export const metadata = {
  title: 'NetScan - Advanced Network Intelligence',
  description: 'Detect live hosts, open ports, and known vulnerabilities with real Nmap scanning.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <nav style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--accent-primary)', boxShadow: '0 0 10px var(--accent-glow)' }}></div>
          <h2 style={{ margin: 0, fontFamily: 'JetBrains Mono', fontSize: '1.2rem', letterSpacing: '2px' }}>NET<span style={{ color: 'var(--accent-primary)' }}>SCAN</span></h2>
        </nav>
        <main className="container">
          {children}
        </main>
      </body>
    </html>
  );
}
