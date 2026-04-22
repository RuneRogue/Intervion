import { useState, useEffect } from 'react';
import axios from 'axios';

export default function AdminPage() {
  const [candidates, setCandidates] = useState([]);
  const [unresolved, setUnresolved] = useState([]);
  const [resolvingId, setResolvingId] = useState(null);
  const [resolveAnswer, setResolveAnswer] = useState("");
  const [discardingId, setDiscardingId] = useState(null);
  const [blockingId, setBlockingId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [candRes, unresRes] = await Promise.all([
          axios.get('http://localhost:5000/candidates'),
          axios.get('http://localhost:5000/unresolved')
        ]);
        setCandidates(candRes.data);
        setUnresolved(unresRes.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  if (loading) return <div className="center-screen"><h3>Loading Dashboard...</h3></div>;

  return (
    <div className="container">
      <h1 className="text-gradient" style={{ marginBottom: '2rem' }}>Admin Dashboard</h1>
      
      {/* Human-in-the-Loop Section */}
      <h2 style={{ color: 'var(--primary)', marginBottom: '1rem', marginTop: '2rem' }}>Unresolved Support Queries</h2>
      {unresolved.length === 0 ? (
        <p style={{ color: 'var(--text-muted)', marginBottom: '3rem' }}>No unresolved queries! The AI is handling everything perfectly. 🎉</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '3rem' }}>
          {unresolved.map(u => (
            <div key={u.id} className="glass-panel" style={{ padding: '1.25rem 1.5rem', borderLeft: '4px solid var(--danger)' }}>
              {/* Card Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', gap: '1rem' }}>
                <strong style={{ color: 'var(--text-main)', fontSize: '1rem', lineHeight: '1.5', flex: 1 }}>
                  {u.question}
                </strong>
                <span style={{ background: '#fee2e2', color: '#dc2626', fontSize: '0.72rem', fontWeight: '700', padding: '3px 10px', borderRadius: '999px', whiteSpace: 'nowrap', flexShrink: 0, letterSpacing: '0.03em' }}>
                  ✕ {u.frequency} failed
                </span>
              </div>

              {/* Resolve Form */}
              {resolvingId === u.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <textarea
                    value={resolveAnswer}
                    onChange={e => setResolveAnswer(e.target.value)}
                    placeholder="Type the verified answer to inject into the AI's knowledge base..."
                    style={{ width: '100%', minHeight: '90px', padding: '12px', borderRadius: '10px', border: '1.5px solid var(--primary)', fontFamily: 'inherit', fontSize: '0.9rem', resize: 'vertical', outline: 'none', boxSizing: 'border-box', background: '#f8faff', color: 'var(--text-main)' }}
                  />
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      className="btn"
                      onClick={async () => {
                        if (!resolveAnswer.trim()) return;
                        await axios.post('http://localhost:5000/resolve-query', { id: u.id, answer: resolveAnswer });
                        setUnresolved(prev => prev.filter(item => item.id !== u.id));
                        setResolvingId(null);
                        setResolveAnswer("");
                      }}
                      style={{ padding: '9px 20px', fontSize: '0.875rem', borderRadius: '8px', fontWeight: '600' }}
                    >✓ Submit to Knowledge Base</button>
                    <button
                      onClick={() => setResolvingId(null)}
                      style={{ padding: '9px 20px', fontSize: '0.875rem', borderRadius: '8px', fontWeight: '600', background: 'transparent', border: '1.5px solid #d1d5db', color: 'var(--text-muted)', cursor: 'pointer' }}
                    >Cancel</button>
                  </div>
                </div>
              ) : (
                /* Action Buttons */
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => { setResolvingId(u.id); setResolveAnswer(""); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 16px', borderRadius: '8px', fontSize: '0.83rem', fontWeight: '600', cursor: 'pointer', border: '1.5px solid var(--primary)', background: 'transparent', color: 'var(--primary)', transition: 'all 0.15s ease' }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--primary)'; }}
                  >✏️ Resolve</button>

                  <button
                    disabled={discardingId === u.id}
                    onClick={async () => {
                      setDiscardingId(u.id);
                      try {
                        await axios.delete(`http://localhost:5000/discard-query/${u.id}`);
                        setUnresolved(prev => prev.filter(item => item.id !== u.id));
                      } catch (err) { console.error(err); }
                      finally { setDiscardingId(null); }
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 16px', borderRadius: '8px', fontSize: '0.83rem', fontWeight: '600', cursor: discardingId === u.id ? 'not-allowed' : 'pointer', border: '1.5px solid #ef4444', background: 'transparent', color: '#ef4444', opacity: discardingId === u.id ? 0.6 : 1, transition: 'all 0.15s ease' }}
                    onMouseEnter={e => { if (discardingId !== u.id) { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff'; } }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#ef4444'; }}
                  >🗑 {discardingId === u.id ? 'Removing...' : 'Discard'}</button>

                  <button
                    disabled={blockingId === u.id}
                    title="Block this topic — future similar questions will be instantly rejected by the AI."
                    onClick={async () => {
                      setBlockingId(u.id);
                      try {
                        await axios.post(`http://localhost:5000/block-query/${u.id}`);
                        setUnresolved(prev => prev.filter(item => item.id !== u.id));
                      } catch (err) { console.error(err); }
                      finally { setBlockingId(null); }
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 16px', borderRadius: '8px', fontSize: '0.83rem', fontWeight: '600', cursor: blockingId === u.id ? 'not-allowed' : 'pointer', border: '1.5px solid #f97316', background: 'transparent', color: '#f97316', opacity: blockingId === u.id ? 0.6 : 1, transition: 'all 0.15s ease' }}
                    onMouseEnter={e => { if (blockingId !== u.id) { e.currentTarget.style.background = '#f97316'; e.currentTarget.style.color = '#fff'; } }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#f97316'; }}
                  >🚫 {blockingId === u.id ? 'Blocking...' : 'Mark Off-Topic'}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <h2 style={{ color: 'var(--primary)', marginBottom: '1rem' }}>Interview Candidates</h2>
      
      {candidates.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>No interviews recorded yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {candidates.map((cand) => (
            <div key={cand.id} className="glass-panel" style={{ padding: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '1.5rem' }}>
                <div>
                  <h2 style={{ color: 'var(--text-main)', marginBottom: '0.2rem', fontSize: '1.8rem' }}>{cand.candidateName}</h2>
                  <span style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>{cand.candidateEmail}</span>
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '600' }}>
                  {new Date(cand.createdAt).toLocaleString()}
                </span>
              </div>
              
              {/* Cheating Flags Section */}
              <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
                <div className="glass-panel" style={{ padding: '10px 20px', borderColor: cand.flags?.tabSwitch ? 'var(--danger)' : 'var(--success)', background: cand.flags?.tabSwitch ? '#fef2f2' : '#ecfdf5' }}>
                  <strong style={{ color: 'var(--text-main)' }}>Tab Switched:</strong>{' '}
                  <span style={{ color: cand.flags?.tabSwitch ? 'var(--danger)' : 'var(--success)', fontWeight: 'bold' }}>
                    {cand.flags?.tabSwitch ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="glass-panel" style={{ padding: '10px 20px', borderColor: cand.flags?.faceMissing ? 'var(--danger)' : 'var(--success)', background: cand.flags?.faceMissing ? '#fef2f2' : '#ecfdf5' }}>
                  <strong style={{ color: 'var(--text-main)' }}>Face Missing:</strong>{' '}
                  <span style={{ color: cand.flags?.faceMissing ? 'var(--danger)' : 'var(--success)', fontWeight: 'bold' }}>
                    {cand.flags?.faceMissing ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="glass-panel" style={{ padding: '10px 20px', borderColor: cand.flags?.multipleFaces ? 'var(--danger)' : 'var(--success)', background: cand.flags?.multipleFaces ? '#fef2f2' : '#ecfdf5' }}>
                  <strong style={{ color: 'var(--text-main)' }}>Multiple Faces:</strong>{' '}
                  <span style={{ color: cand.flags?.multipleFaces ? 'var(--danger)' : 'var(--success)', fontWeight: 'bold' }}>
                    {cand.flags?.multipleFaces ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>

              {/* Questions and Videos */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {cand.questions.map((q, idx) => (
                  <div key={idx} style={{ background: 'var(--bg-main)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-light)' }}>
                    <h4 style={{ marginBottom: '1rem', color: 'var(--text-main)', fontSize: '1.1rem', lineHeight: '1.5' }}>
                      <span style={{ color: 'var(--primary)', fontWeight: '800' }}>Q{idx + 1}:</span> {q}
                    </h4>
                    {cand.videoURLs && cand.videoURLs[idx] ? (
                      <video 
                        src={cand.videoURLs[idx]} 
                        controls 
                        style={{ width: '100%', maxWidth: '480px', borderRadius: '8px', border: '1px solid var(--border-light)' }}
                      />
                    ) : (
                      <span style={{ color: 'var(--danger)', fontWeight: 'bold' }}>No video recorded</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
