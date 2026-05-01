'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import LiveTerminal from '../../components/LiveTerminal';
import ReactMarkdown from 'react-markdown';


function NetworkTopology({ scan }) {
  const [hoveredNode, setHoveredNode] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [nodePositions, setNodePositions] = useState({});
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [draggedNode, setDraggedNode] = useState(null);
  const [mouseStart, setMouseStart] = useState({ x: 0, y: 0 });
  const [customNote, setCustomNote] = useState('');
  const [customFlag, setCustomFlag] = useState('none');
  const [savingFlag, setSavingFlag] = useState(false);

  useEffect(() => {
    if (selectedNode && selectedNode.data) {
      setCustomNote(selectedNode.data.notes || '');
      setCustomFlag(selectedNode.data.security_flag || 'none');
    } else {
      setCustomNote('');
      setCustomFlag('none');
    }
  }, [selectedNode]);

  const saveNodeFlag = async () => {
    if (!selectedNode) return;
    setSavingFlag(true);
    try {
      const endpoint = selectedNode.type === 'host'
        ? `http://127.0.0.1:8000/api/hosts/${selectedNode.data.id}/flag`
        : `http://127.0.0.1:8000/api/ports/${selectedNode.data.id}/flag`;

      await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: customNote,
          security_flag: customFlag
        })
      });

      selectedNode.data.notes = customNote;
      selectedNode.data.security_flag = customFlag;
    } catch (e) {
      console.error(e);
    } finally {
      setSavingFlag(false);
    }
  };

  const width = 800;
  const height = 400;
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = 120;

  useEffect(() => {
    if (!scan || !scan.hosts) return;
    const initialPositions = {};

    // Center node
    initialPositions['center'] = { x: centerX, y: centerY };

    scan.hosts.forEach((host, index) => {
      const angle = (index / scan.hosts.length) * 2 * Math.PI;
      const hx = centerX + radius * Math.cos(angle);
      const hy = centerY + radius * Math.sin(angle);
      initialPositions[`host-${host.id}`] = { x: hx, y: hy };

      const openPorts = host.ports ? host.ports.filter(p => p.state === 'open') : [];
      openPorts.forEach((port, pIndex) => {
        const pAngle = angle + ((pIndex - (openPorts.length - 1) / 2) * (Math.PI / 8));
        const px = hx + 60 * Math.cos(pAngle);
        const py = hy + 60 * Math.sin(pAngle);
        initialPositions[`port-${port.id}`] = { x: px, y: py };
      });
    });

    setNodePositions(initialPositions);
  }, [scan]);

  if (!scan || !scan.hosts || scan.hosts.length === 0) return null;



  const handleMouseDownCanvas = (e) => {
    if (e.target.tagName === 'svg' || e.target.id === 'grid-bg') {
      setIsDraggingCanvas(true);
      setMouseStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMoveCanvas = (e) => {
    if (isDraggingCanvas) {
      const dx = e.clientX - mouseStart.x;
      const dy = e.clientY - mouseStart.y;
      setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      setMouseStart({ x: e.clientX, y: e.clientY });
    } else if (draggedNode) {
      const dx = (e.clientX - mouseStart.x) / zoom;
      const dy = (e.clientY - mouseStart.y) / zoom;
      setNodePositions(prev => ({
        ...prev,
        [draggedNode]: {
          x: prev[draggedNode].x + dx,
          y: prev[draggedNode].y + dy
        }
      }));
      setMouseStart({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUpCanvas = () => {
    setIsDraggingCanvas(false);
    setDraggedNode(null);
  };

  const handleMouseDownNode = (nodeId, e) => {
    e.stopPropagation();
    setDraggedNode(nodeId);
    setMouseStart({ x: e.clientX, y: e.clientY });
  };

  // Reconstruct nodes and edges based on state positions
  const nodes = [];
  const edges = [];

  const centerPos = nodePositions['center'] || { x: centerX, y: centerY };
  const centerNode = {
    id: 'center',
    label: scan.target,
    x: centerPos.x,
    y: centerPos.y,
    type: 'target',
    color: 'var(--accent-primary)',
    size: 24
  };
  nodes.push(centerNode);

  scan.hosts.forEach((host, index) => {
    const hostPos = nodePositions[`host-${host.id}`] || { x: centerX, y: centerY };
    const hostNode = {
      id: `host-${host.id}`,
      label: host.ip_address,
      x: hostPos.x,
      y: hostPos.y,
      type: 'host',
      data: host,
      color: host.risk_score > 40 ? 'var(--accent-danger)' : '#10b981',
      size: 18
    };
    nodes.push(hostNode);

    edges.push({
      id: `edge-center-${host.id}`,
      source: centerNode,
      target: hostNode,
      color: 'rgba(255,255,255,0.15)'
    });

    const openPorts = host.ports ? host.ports.filter(p => p.state === 'open') : [];
    openPorts.forEach((port, pIndex) => {
      const portPos = nodePositions[`port-${port.id}`] || { x: centerX, y: centerY };
      const portNode = {
        id: `port-${port.id}`,
        label: `${port.port_number}/${port.protocol}`,
        x: portPos.x,
        y: portPos.y,
        type: 'port',
        data: port,
        color: 'rgba(255,255,255,0.4)',
        size: 8
      };
      nodes.push(portNode);

      edges.push({
        id: `edge-host-${host.id}-port-${port.id}`,
        source: hostNode,
        target: portNode,
        color: 'rgba(255,255,255,0.1)'
      });
    });
  });

  return (
    <div className="panel" style={{ padding: '1.5rem', marginBottom: '2rem', position: 'relative', overflow: 'hidden' }}>
      <style>{`
        @keyframes flow {
          to { stroke-dashoffset: -20; }
        }
        .edge-flow {
          stroke-dasharray: 5, 5;
          animation: flow 1s linear infinite;
        }
        .radar-pulse {
          transform-origin: center;
          animation: pulse 3s ease-out infinite;
        }
        @keyframes pulse {
          0% { r: 10px; opacity: 1; }
          100% { r: 200px; opacity: 0; }
        }
      `}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h3 style={{ color: 'var(--accent-primary)', fontSize: '1.2rem', letterSpacing: '1px', margin: 0 }}>Visual Topology Map</h3>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: '1rem' }}>
          <span>🖱️ Use action buttons to Zoom</span>
          <span>Drag nodes to reposition</span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1.5rem', flexDirection: 'row', flexWrap: 'wrap' }}>
        <div
          style={{
            flex: '2 1 500px',
            background: 'rgba(0,0,0,0.4)',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            overflow: 'hidden',
            position: 'relative',
            height: height,
            cursor: isDraggingCanvas ? 'grabbing' : 'grab'
          }}
          onMouseDown={handleMouseDownCanvas}
          onMouseMove={handleMouseMoveCanvas}
          onMouseUp={handleMouseUpCanvas}
          onMouseLeave={handleMouseUpCanvas}
        >
          {/* Zoom Controls */}
          <div style={{
            position: 'absolute',
            bottom: '1rem',
            right: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            zIndex: 10
          }}>
            <button
              onClick={(e) => { e.stopPropagation(); setZoom(prev => Math.min(prev * 1.2, 3)); }}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                background: 'rgba(20, 20, 25, 0.9)',
                border: '1px solid var(--border-color)',
                color: 'var(--accent-primary)',
                fontWeight: 'bold',
                fontSize: '1.2rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s'
              }}
            >
              +
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setZoom(prev => Math.max(prev / 1.2, 0.5)); }}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                background: 'rgba(20, 20, 25, 0.9)',
                border: '1px solid var(--border-color)',
                color: 'var(--accent-primary)',
                fontWeight: 'bold',
                fontSize: '1.2rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s'
              }}
            >
              -
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setZoom(1); setPan({ x: 0, y: 0 }); }}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                background: 'rgba(20, 20, 25, 0.9)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-muted)',
                fontWeight: 'bold',
                fontSize: '1rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s'
              }}
            >
              ⟲
            </button>
          </div>

          <svg width="100%" height="100%" style={{ pointerEvents: 'all' }}>
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
              </pattern>

              <filter id="glow-primary" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>

              <filter id="glow-danger" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            <rect id="grid-bg" width="100%" height="100%" fill="url(#grid)" />

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>

              <circle cx={centerNode.x} cy={centerNode.y} r="20" fill="none" stroke="var(--accent-primary)" strokeWidth="2" className="radar-pulse" style={{ pointerEvents: 'none' }} />
              <circle cx={centerNode.x} cy={centerNode.y} r="20" fill="none" stroke="var(--accent-primary)" strokeWidth="1" className="radar-pulse" style={{ animationDelay: '1.5s', pointerEvents: 'none' }} />

              {edges.map(edge => {
                const isHovered = hoveredNode && (edge.source.id === hoveredNode.id || edge.target.id === hoveredNode.id);
                return (
                  <g key={edge.id}>
                    <line
                      x1={edge.source.x}
                      y1={edge.source.y}
                      x2={edge.target.x}
                      y2={edge.target.y}
                      stroke={isHovered ? 'var(--accent-primary)' : edge.color}
                      strokeWidth={isHovered ? 2.5 : 1}
                      className={isHovered ? 'edge-flow' : ''}
                      style={{ transition: 'stroke 0.2s, stroke-width 0.2s' }}
                    />
                    <circle r="3" fill={isHovered ? 'var(--accent-primary)' : 'rgba(255,255,255,0.4)'}>
                      <animateMotion
                        dur="2s"
                        repeatCount="indefinite"
                        path={`M ${edge.source.x} ${edge.source.y} L ${edge.target.x} ${edge.target.y}`}
                      />
                    </circle>
                  </g>
                );
              })}

              {nodes.map(node => {
                const isHovered = hoveredNode && hoveredNode.id === node.id;
                const isSelected = selectedNode && selectedNode.id === node.id;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onMouseEnter={() => setHoveredNode(node)}
                    onMouseLeave={() => setHoveredNode(null)}
                    onClick={() => setSelectedNode(isSelected ? null : node)}
                    onMouseDown={(e) => handleMouseDownNode(node.id, e)}
                    style={{ cursor: draggedNode === node.id ? 'grabbing' : 'pointer' }}
                  >
                    {node.type === 'target' ? (
                      <polygon
                        points="0,-24 20.78,-12 20.78,12 0,24 -20.78,12 -20.78,-12"
                        fill="rgba(16, 185, 129, 0.2)"
                        stroke="var(--accent-primary)"
                        strokeWidth={isSelected ? 3 : 2}
                        style={{
                          transition: 'all 0.2s',
                          filter: 'url(#glow-primary)'
                        }}
                      />
                    ) : node.type === 'host' ? (
                      <>
                        <circle
                          r={node.size + (isHovered ? 4 : 0)}
                          fill="rgba(10, 10, 15, 0.8)"
                          stroke={node.color}
                          strokeWidth={isSelected ? 3 : 2}
                          style={{
                            transition: 'all 0.2s',
                            filter: node.data.risk_score > 40 ? 'url(#glow-danger)' : 'none'
                          }}
                        />
                        <circle
                          r={(node.size / 2) + (isHovered ? 2 : 0)}
                          fill={node.color}
                          opacity={0.8}
                        />
                      </>
                    ) : (
                      <circle
                        r={node.size + (isHovered ? 2 : 0)}
                        fill={node.color}
                        stroke={isSelected ? '#ffffff' : 'none'}
                        strokeWidth={1}
                      />
                    )}

                    {node.type !== 'port' && (
                      <text
                        y={node.size + 18}
                        textAnchor="middle"
                        fill={isHovered || isSelected ? 'var(--accent-primary)' : 'var(--text-muted)'}
                        fontSize="0.75rem"
                        fontWeight={isSelected ? 'bold' : 'normal'}
                        className="mono"
                        style={{ transition: 'fill 0.2s', pointerEvents: 'none' }}
                      >
                        {node.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        <div style={{ flex: '1 1 250px' }}>
          <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-color)', height: '100%' }}>
            <h4 style={{ color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', marginBottom: '1rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '1px' }}>Node Inspector</h4>

            {selectedNode ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Type</div>
                  <div style={{ color: 'var(--accent-primary)', fontWeight: 600, fontSize: '0.9rem' }}>{selectedNode.type.toUpperCase()}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Identifier</div>
                  <div className="mono" style={{ color: 'var(--text-main)', wordBreak: 'break-all' }}>{selectedNode.label}</div>
                </div>

                {selectedNode.type === 'host' && (
                  <>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Risk Assessment</div>
                      <div style={{ color: selectedNode.data.risk_score > 40 ? 'var(--accent-danger)' : '#10b981', fontWeight: 800, fontSize: '1.2rem' }}>{selectedNode.data.risk_score}/100</div>
                    </div>
                    {selectedNode.data.hostname && (
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Hostname</div>
                        <div>{selectedNode.data.hostname}</div>
                      </div>
                    )}
                    {selectedNode.data.os_hint && (
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>OS Detected</div>
                        <div style={{ fontSize: '0.85rem' }}>{selectedNode.data.os_hint}</div>
                      </div>
                    )}
                  </>
                )}

                {selectedNode.type === 'port' && (
                  <>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Service Mapping</div>
                      <div style={{ fontWeight: 600 }}>{selectedNode.data.service}</div>
                    </div>
                    {selectedNode.data.version && (
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Version Detail</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{selectedNode.data.version}</div>
                      </div>
                    )}

                    {selectedNode.data.cve_intel && selectedNode.data.cve_intel.length > 0 && (
                      <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                        <div style={{ fontSize: '0.7rem', color: 'var(--accent-danger)', textTransform: 'uppercase', marginBottom: '0.5rem', fontWeight: 'bold' }}>⚠️ Detected Vulnerabilities</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {selectedNode.data.cve_intel.map((cve, i) => (
                            <div key={i} style={{ background: 'rgba(239, 68, 68, 0.05)', borderLeft: '2px solid var(--accent-danger)', padding: '0.8rem', borderRadius: '4px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                                <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}>{cve.cve}</span>
                                <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'var(--accent-danger)', color: 'white', borderRadius: '3px', fontWeight: 'bold' }}>{cve.severity}</span>
                              </div>
                              <div style={{ fontSize: '0.7rem', opacity: 0.8, marginBottom: '0.6rem' }}>{cve.description}</div>

                              <div style={{ borderTop: '1px solid rgba(239, 68, 68, 0.1)', paddingTop: '0.5rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                  <span style={{ color: 'var(--text-muted)' }}>Attack_Likelihood</span>
                                  <span style={{ color: 'var(--accent-danger)', fontWeight: 'bold' }}>{Math.round(cve.exploit_probability * 100)}%</span>
                                </div>
                                <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
                                  <div style={{
                                    height: '100%',
                                    width: `${cve.exploit_probability * 100}%`,
                                    background: cve.exploit_probability > 0.8 ? 'var(--accent-danger)' : 'var(--accent-secondary)',
                                    boxShadow: '0 0 10px rgba(239, 68, 68, 0.3)'
                                  }} />
                                </div>
                                {cve.public_exploit && (
                                  <div style={{ fontSize: '0.6rem', color: 'var(--accent-danger)', marginTop: '6px', fontStyle: 'italic' }}>
                                    ● WEAPONIZED_EXPLOIT_AVAILABLE
                                  </div>
                                )}

                                {cve.exploit_urls && cve.exploit_urls.length > 0 && (
                                  <div style={{ marginTop: '0.8rem', borderTop: '1px dashed rgba(255,255,255,0.05)', paddingTop: '0.5rem' }}>
                                    <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>Exploit_Sources:</div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                      {cve.exploit_urls.map((url, idx) => (
                                        <a key={idx} href={url} target="_blank" rel="noreferrer" style={{
                                          fontSize: '0.65rem',
                                          color: 'var(--accent-primary)',
                                          textDecoration: 'none',
                                          whiteSpace: 'nowrap',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          display: 'block'
                                        }}>
                                          ↳ {url.split('/').pop() || 'Advisory'}
                                        </a>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {selectedNode.type === 'host' && selectedNode.data.country && (
                  <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Geographic Intel</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div className="mono" style={{ fontSize: '0.75rem' }}>
                        <span style={{ color: 'var(--text-muted)' }}>LOC: </span>
                        {selectedNode.data.city}, {selectedNode.data.country}
                      </div>
                      <div className="mono" style={{ fontSize: '0.75rem' }}>
                        <span style={{ color: 'var(--text-muted)' }}>ORG: </span>
                        {selectedNode.data.organization || 'UNKNOWN_ISP'}
                      </div>
                      <div className="mono" style={{ fontSize: '0.65rem', color: 'var(--accent-cyan)' }}>
                        {selectedNode.data.latitude?.toFixed(4)}, {selectedNode.data.longitude?.toFixed(4)}
                      </div>
                    </div>
                  </div>
                )}

                {selectedNode.type === 'host' && selectedNode.data.cve_intel && selectedNode.data.cve_intel.length > 0 && (
                  <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--accent-danger)', textTransform: 'uppercase', marginBottom: '0.5rem', fontWeight: 'bold' }}>⚠️ Aggregated Risk Exposure</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {selectedNode.data.cve_intel.map((cve, i) => (
                        <div key={i} style={{ background: 'rgba(239, 68, 68, 0.05)', borderLeft: '2px solid var(--accent-danger)', padding: '0.5rem' }}>
                          <div className="mono" style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--accent-danger)' }}>{cve.cve}</div>
                          <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>{cve.description}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem', marginTop: '0.5rem' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Manual Flag Context</div>

                  <select
                    value={customFlag}
                    onChange={(e) => setCustomFlag(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.5rem',
                      background: 'rgba(20, 20, 25, 0.8)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      outline: 'none',
                      marginBottom: '0.5rem'
                    }}
                  >
                    <option value="none">🏳️ No Flag</option>
                    <option value="safe">🟢 Verified Safe</option>
                    <option value="suspicious">🟡 Suspicious</option>
                    <option value="vulnerable">🟠 Vulnerable</option>
                    <option value="compromised">🔴 Compromised</option>
                  </select>

                  <textarea
                    placeholder="Add manual contextual security notes..."
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    style={{
                      width: '100%',
                      height: '60px',
                      padding: '0.5rem',
                      background: 'rgba(20, 20, 25, 0.8)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                      resize: 'none',
                      outline: 'none',
                      marginBottom: '0.5rem'
                    }}
                  />

                  <button
                    onClick={saveNodeFlag}
                    disabled={savingFlag}
                    style={{
                      width: '100%',
                      padding: '0.5rem',
                      background: 'var(--accent-primary)',
                      color: 'var(--bg-dark)',
                      fontWeight: 'bold',
                      fontSize: '0.85rem',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: savingFlag ? 'not-allowed' : 'pointer',
                      opacity: savingFlag ? 0.7 : 1,
                      transition: 'opacity 0.2s'
                    }}
                  >
                    {savingFlag ? 'Saving...' : '💾 Save Context'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', paddingTop: '2rem' }}>
                💡 Click an asset node to read isolated data. Drag to organize.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


function IntelligenceBriefing({ scanId, initialSummary }) {
  const [summary, setSummary] = useState(initialSummary || '');
  const [loading, setLoading] = useState(false);

  // Sync with initialSummary if it changes (e.g. on first load)
  useEffect(() => {
    if (initialSummary && !summary) {
      setSummary(initialSummary);
    }
  }, [initialSummary]);

  const generateSummary = async (regenerate = false) => {
    setLoading(true);
    try {
      const url = `http://127.0.0.1:8000/api/scans/${scanId}/summary${regenerate ? '?regenerate=true' : ''}`;
      const res = await fetch(url);
      const data = await res.json();
      setSummary(data.summary);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel" style={{
      marginBottom: '2rem',
      border: '1px solid var(--accent-primary)',
      background: 'rgba(0, 10, 0, 0.8)',
      padding: '0',
      overflow: 'hidden',
      boxShadow: '0 0 30px rgba(16, 185, 129, 0.05)',
      borderRadius: '12px'
    }}>
      <div style={{
        background: 'var(--accent-primary)',
        color: 'var(--bg-dark)',
        padding: '0.6rem 1.2rem',
        fontSize: '0.7rem',
        fontWeight: 'bold',
        letterSpacing: '3px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        textTransform: 'uppercase'
      }}>
        <span>[ TOP_SECRET // OPERATION_INTEL ]</span>
        <span style={{ opacity: 0.8 }}>SECURITY_CLEARANCE_L4</span>
      </div>

      <div style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="animate-pulse" style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--accent-primary)', boxShadow: '0 0 10px var(--accent-primary)' }} />
            <div>
              <h3 style={{ margin: 0, fontSize: '0.95rem', color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '1px' }}>Intelligence_Agent_v2.1</h3>
              <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', marginTop: '2px' }}>STATUS: READY_FOR_ANALYSIS</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button 
              onClick={() => generateSummary(false)} 
              disabled={loading || summary} 
              className="btn" 
              style={{ 
                padding: '0.5rem 1.2rem', 
                fontSize: '0.75rem', 
                borderRadius: '4px', 
                background: summary ? 'rgba(255,255,255,0.05)' : 'transparent', 
                border: `1px solid ${summary ? 'rgba(255,255,255,0.1)' : 'var(--accent-primary)'}`, 
                color: summary ? 'var(--text-muted)' : 'var(--accent-primary)', 
                boxShadow: 'none',
                cursor: (loading || summary) ? 'not-allowed' : 'pointer'
              }}
            >
              {loading && !summary ? 'DECRYPTING_INTEL...' : (summary ? 'INTEL_RETAINED' : 'EXECUTE_BRIEFING')}
            </button>
            
            {summary && (
              <button 
                onClick={() => generateSummary(true)} 
                disabled={loading} 
                className="btn" 
                style={{ 
                  padding: '0.5rem 1.2rem', 
                  fontSize: '0.75rem', 
                  borderRadius: '4px', 
                  background: 'transparent', 
                  border: '1px solid var(--accent-secondary)', 
                  color: 'var(--accent-secondary)', 
                  boxShadow: 'none' 
                }}
              >
                {loading ? 'REGENERATING...' : '🔄 REGENERATE_INTEL'}
              </button>
            )}
          </div>
        </div>

        {summary ? (
          <div className="markdown-body" style={{
            fontSize: '0.85rem',
            lineHeight: '1.8',
            color: 'var(--text-main)',
            padding: '1.5rem',
            background: 'rgba(0,0,0,0.4)',
            borderRadius: '8px',
            border: '1px solid rgba(16, 185, 129, 0.1)',
            position: 'relative',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word',
            maxHeight: '600px',
            overflowY: 'auto'
          }}>
            <div style={{ position: 'absolute', top: '1rem', right: '1rem', fontSize: '0.6rem', color: 'rgba(16, 185, 129, 0.3)', fontWeight: 'bold' }}>VERIFIED_INTEL</div>
            <ReactMarkdown>{summary}</ReactMarkdown>
          </div>
        ) : (
          <div style={{
            color: 'var(--text-muted)',
            fontSize: '0.8rem',
            fontStyle: 'italic',
            padding: '3rem 1rem',
            textAlign: 'center',
            border: '1px dashed rgba(16, 185, 129, 0.2)',
            borderRadius: '8px',
            background: 'rgba(0,0,0,0.2)'
          }}>
            [ SYSTEM_IDLE ]<br />
            <span style={{ fontSize: '0.7rem', opacity: 0.6, marginTop: '0.5rem', display: 'block' }}>Initialize the Intelligence Agent to generate an operational briefing of the target environment.</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ScanDetails() {
  const { id } = useParams();
  const [scan, setScan] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [expandedPortId, setExpandedPortId] = useState(null);

  const downloadJSON = () => {
    if (!scan) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(scan, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `scan_report_${scan.id}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  useEffect(() => {
    if (!id) return;
    const fetchScan = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:8000/api/scans/${id}`);

        const data = await res.json();
        setScan(data);
      } catch (e) {
        console.error(e);
      }
    };
    fetchScan();
    const interval = setInterval(fetchScan, 3000);
    return () => clearInterval(interval);
  }, [id]);

  if (!scan) return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading scan data...</div>;

  const filteredHosts = scan.hosts?.filter(host => {
    const matchesQuery =
      host.ip_address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (host.hostname && host.hostname.toLowerCase().includes(searchQuery.toLowerCase())) ||
      host.ports.some(p => p.service.toLowerCase().includes(searchQuery.toLowerCase()) || p.port_number.toString().includes(searchQuery.toLowerCase()));

    const matchesRisk =
      riskFilter === 'all' ||
      (riskFilter === 'critical' && host.risk_score >= 80) ||
      (riskFilter === 'high' && host.risk_score >= 60) ||
      (riskFilter === 'medium' && host.risk_score >= 30 && host.risk_score < 60) ||
      (riskFilter === 'low' && host.risk_score < 30);

    return matchesQuery && matchesRisk;
  });

  return (
    <div>
      <div style={{ marginBottom: '2rem' }}>
        <Link href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: '0.9rem', marginBottom: '1rem', display: 'inline-block' }}>
          ← Back to Dashboard
        </Link>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1>Scan <span style={{ color: 'var(--accent-primary)' }}>#{scan.id}</span></h1>
          <span className={`badge ${scan.status}`}>{scan.status}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', marginTop: '1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          <div><strong style={{ color: 'var(--text-main)' }}>Target:</strong> <span className="mono">{scan.target}</span></div>
          <div><strong style={{ color: 'var(--text-main)' }}>Type:</strong> <span style={{ textTransform: 'uppercase' }}>{scan.scan_type}</span></div>
          <div><strong style={{ color: 'var(--text-main)' }}>Started:</strong> {new Date(scan.started_at).toLocaleString()}</div>
          {scan.custom_params && (
            <div><strong style={{ color: 'var(--text-main)' }}>Nmap Args:</strong> <span className="mono" style={{ background: 'rgba(0,0,0,0.3)', padding: '0.2rem 0.5rem', borderRadius: '4px', color: 'var(--accent-primary)' }}>{scan.custom_params}</span></div>
          )}
          {scan.completed_at && (
            <div><strong style={{ color: 'var(--text-main)' }}>Duration:</strong> {Math.round((new Date(scan.completed_at) - new Date(scan.started_at)) / 1000)}s</div>
          )}
        </div>

      </div>

      <NetworkTopology scan={scan} />

      <IntelligenceBriefing scanId={scan.id} initialSummary={scan.ai_summary} />

      <LiveTerminal scanId={scan.id} status={scan.status} />


      {/* Search, Filters & Export Panel */}
      <div className="panel" style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', background: 'rgba(0,0,0,0.2)', marginBottom: '1.5rem', padding: '1rem' }}>
        <div style={{ flex: '1 1 300px', position: 'relative' }}>
          <input
            type="text"
            placeholder="🔍 Search by IP, Hostname, Service, or Port..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              background: 'rgba(20, 20, 25, 0.8)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              color: 'var(--text-main)',
              fontSize: '0.9rem',
              transition: 'all 0.2s',
              outline: 'none'
            }}
          />
        </div>

        <div style={{ flex: '0 1 200px' }}>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            style={{
              width: '100%',
              padding: '0.75rem 1rem',
              background: 'rgba(20, 20, 25, 0.8)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              color: 'var(--text-main)',
              fontSize: '0.9rem',
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="all">Risk Assessment: ALL</option>
            <option value="critical">🔴 Critical (80-100)</option>
            <option value="high">🟠 High Risk (60-79)</option>
            <option value="medium">🟡 Medium Risk (30-59)</option>
            <option value="low">🟢 Low Risk (0-29)</option>
          </select>
        </div>

        <button
          onClick={downloadJSON}
          style={{
            padding: '0.75rem 1.5rem',
            background: 'var(--accent-primary)',
            color: 'var(--bg-dark)',
            fontWeight: 'bold',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.9rem',
            transition: 'opacity 0.2s'
          }}
        >
          📥 Export Report (JSON)
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {scan.status === 'failed' && (
          <div className="panel" style={{ border: '1px solid rgba(239, 68, 68, 0.3)', background: 'var(--accent-danger-glow)', padding: '2rem' }}>
            <h3 style={{ color: 'var(--accent-danger)', marginBottom: '0.5rem' }}>Scan Execution Failed</h3>
            <p style={{ color: 'var(--text-main)', fontSize: '0.95rem', marginBottom: '1rem' }}>
              The scan job encountered a fatal error and could not complete.
            </p>
            {scan.error_message && (
              <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.5rem' }}>Error Output</div>
                <code className="mono" style={{ color: '#f87171', fontSize: '0.9rem', wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{scan.error_message}</code>
              </div>
            )}
          </div>
        )}

        {scan.hosts?.length === 0 && scan.status === 'completed' && (
          <div className="panel" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
            No live hosts were discovered on this target.
          </div>
        )}

        {scan.hosts?.length > 0 && filteredHosts?.length === 0 && (
          <div className="panel" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem' }}>
            No discovered hosts match the filter criteria.
          </div>
        )}

        {scan.status === 'running' && scan.hosts?.length === 0 && (
          <div className="panel animate-pulse" style={{ textAlign: 'center', color: 'var(--accent-primary)', padding: '3rem' }}>
            Nmap is currently scanning the network. Please wait...
          </div>
        )}

        {filteredHosts?.map(host => {
          const openPorts = host.ports.filter(p => p.state === 'open');
          return (
            <div key={host.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
                <div>
                  <h2 className="mono" style={{ fontSize: '1.5rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--accent-primary)', boxShadow: '0 0 10px var(--accent-glow)' }}></div>
                    {host.ip_address}
                  </h2>
                  <div style={{ display: 'flex', gap: '1rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    {host.hostname && <span><strong>Host:</strong> {host.hostname}</span>}
                    {host.os_hint && <span><strong>OS:</strong> {host.os_hint}</span>}
                    {host.mac_address && <span className="mono"><strong>MAC:</strong> {host.mac_address}</span>}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '2rem', fontWeight: 800, color: host.risk_score > 50 ? 'var(--accent-danger)' : 'var(--accent-primary)', lineHeight: 1 }}>
                    {host.risk_score}
                  </div>
                  <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '1px', marginTop: '0.25rem' }}>Risk Score</div>
                </div>
              </div>

              {/* Ports */}
              <div>
                <h3 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--text-muted)' }}>Discovered Ports</h3>
                {host.ports.length === 0 ? (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No open ports detected.</p>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                    {host.ports.map(port => {
                      const isExpanded = expandedPortId === port.id;
                      return (
                        <div 
                          key={port.id} 
                          onClick={() => setExpandedPortId(isExpanded ? null : port.id)}
                          style={{
                            background: port.state === 'open' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(255,255,255,0.02)',
                            border: `1px solid ${isExpanded ? 'var(--accent-primary)' : (port.state === 'open' ? 'rgba(16, 185, 129, 0.2)' : 'var(--border-color)')}`,
                            padding: '1rem',
                            borderRadius: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                            cursor: 'pointer',
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                            width: isExpanded ? '100%' : 'calc(33.33% - 0.5rem)',
                            minWidth: isExpanded ? '100%' : '200px',
                            boxShadow: isExpanded ? '0 0 30px rgba(16, 185, 129, 0.1)' : 'none',
                            position: 'relative',
                            overflow: 'hidden'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                              <span className="mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: port.state === 'open' ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                                {port.port_number}
                              </span>
                              <span style={{ fontSize: '0.6rem', textTransform: 'uppercase', color: 'var(--text-muted)', border: '1px solid var(--border-color)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                                {port.protocol}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', fontWeight: 600 }}>{port.service}</div>
                          </div>
                          
                          {port.version && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{port.version}</div>}

                          {/* Inline Expansion Details */}
                          {isExpanded && (
                            <div className="animate-in" style={{ marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
                              {port.cve_intel && port.cve_intel.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--accent-danger)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>⚠️ Operational Risk Intelligence</div>
                                  {port.cve_intel.map((cve, i) => (
                                    <div key={i} style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.1)' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                        <span className="mono" style={{ color: 'var(--accent-danger)', fontWeight: 'bold' }}>{cve.cve}</span>
                                        <span style={{ fontSize: '0.65rem', background: 'var(--accent-danger)', color: 'white', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold' }}>{cve.severity}</span>
                                      </div>
                                      <div style={{ fontSize: '0.8rem', color: 'var(--text-main)', marginBottom: '1rem', opacity: 0.9 }}>{cve.description}</div>
                                      
                                      <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                                        <div style={{ flex: '1' }}>
                                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', marginBottom: '4px' }}>
                                            <span style={{ color: 'var(--text-muted)' }}>EXPLOIT_PROBABILITY</span>
                                            <span style={{ color: 'var(--accent-danger)', fontWeight: 'bold' }}>{Math.round(cve.exploit_probability * 100)}%</span>
                                          </div>
                                          <div style={{ height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px' }}>
                                            <div style={{ height: '100%', width: `${cve.exploit_probability * 100}%`, background: 'var(--accent-danger)', boxShadow: '0 0 10px var(--accent-danger)' }} />
                                          </div>
                                        </div>
                                        {cve.exploit_urls && cve.exploit_urls.length > 0 && (
                                          <div style={{ flex: '1' }}>
                                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginBottom: '4px' }}>WEAPONIZED_SOURCES</div>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                              {cve.exploit_urls.map((url, idx) => (
                                                <a key={idx} href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--accent-primary)', fontSize: '0.7rem', textDecoration: 'none' }}>
                                                  ↳ {url.split('/').pop() || 'Reference'}
                                                </a>
                                              ))}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>
                                  [ NO_KNOWN_VULNERABILITIES_MATCHED ]
                                </div>
                              )}
                              <div style={{ marginTop: '1rem', fontSize: '0.6rem', color: 'var(--text-muted)', textAlign: 'right', fontStyle: 'italic' }}>CLICK_TO_COLLAPSE</div>
                            </div>
                          )}

                          {/* Mini Warning Badge when collapsed */}
                          {!isExpanded && port.cve_intel && port.cve_intel.length > 0 && (
                            <div style={{ 
                              position: 'absolute', 
                              top: '0.5rem', 
                              right: '0.5rem', 
                              width: '8px', 
                              height: '8px', 
                              borderRadius: '50%', 
                              background: 'var(--accent-danger)',
                              boxShadow: '0 0 10px var(--accent-danger)'
                            }} />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Vulnerabilities */}
              {(() => {
                const filteredVulns = (host.vulnerabilities || []).filter(v => {
                  const desc = v.description?.toLowerCase() || '';
                  const noise = ["not vulnerable", "might not be vulnerable", "could not find", "failed", "null byte did not work"];
                  const isNoisy = noise.some(m => desc.includes(m));
                  const isUnknown = v.severity?.toLowerCase() === 'unknown';
                  return !isNoisy && !isUnknown;
                });

                if (filteredVulns.length === 0) return null;

                return (
                  <div style={{ marginTop: '2rem' }}>
                    <h3 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--accent-danger)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ background: 'var(--accent-danger)', color: 'white', padding: '0.1rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem' }}>
                        {filteredVulns.length}
                      </span>
                      Identified Vulnerabilities
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {filteredVulns.map(vuln => {
                        const isCritical = vuln.severity === 'critical' || vuln.severity === 'high';
                        return (
                          <div key={vuln.id} style={{
                            background: isCritical ? 'var(--accent-danger-glow)' : 'rgba(245, 158, 11, 0.1)',
                            border: `1px solid ${isCritical ? 'rgba(239, 68, 68, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                            padding: '1rem',
                            borderRadius: '8px',
                            display: 'flex',
                            gap: '1rem'
                          }}>
                            <div style={{
                              background: isCritical ? 'var(--accent-danger)' : '#f59e0b',
                              color: 'white',
                              padding: '0.25rem 0.5rem',
                              borderRadius: '6px',
                              fontWeight: 800,
                              fontSize: '0.8rem',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: '50px'
                            }}>
                              {vuln.cvss_score > 0 ? vuln.cvss_score.toFixed(1) : vuln.severity.toUpperCase()}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <span className="mono" style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.9rem' }}>{vuln.cve_id}</span>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{vuln.severity} Risk</span>
                              </div>
                              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>{vuln.description}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
}
