import { Link } from 'react-router-dom';

export default function LandingPage() {
  return (
    <div className="container">
      <div className="center-screen" style={{ flexDirection: 'column' }}>
        <div className="glass-panel animate-fade-in" style={{ padding: '4rem 3rem', maxWidth: '800px', textAlign: 'center', marginBottom: '3rem' }}>
          <h1 className="text-gradient" style={{ fontSize: '3.5rem', marginBottom: '1.5rem', lineHeight: '1.2' }}>
            Next-Gen AI Interview Platform
          </h1>
          <p style={{ fontSize: '1.2rem', color: 'var(--text-muted)', marginBottom: '3rem', lineHeight: '1.6' }}>
            Intervion uses advanced artificial intelligence to conduct rigorous, automated mock interviews. 
            Upload your resume, verify your identity, and get evaluated instantly through our secure live-recording environment.
          </p>
          
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Link to="/login">
              <button className="btn" style={{ padding: '16px 40px', fontSize: '1.2rem', boxShadow: '0 10px 25px -5px rgba(37, 99, 235, 0.4)' }}>
                Get Started
              </button>
            </Link>
          </div>
        </div>

        {/* Features Section */}
        <div className="animate-fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '2rem', width: '100%', maxWidth: '1000px', animationDelay: '0.2s', opacity: 0, animationFillMode: 'forwards' }}>
          <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
            <h3 style={{ color: 'var(--primary)', marginBottom: '1rem', fontSize: '1.3rem' }}>Smart Questioning</h3>
            <p style={{ color: 'var(--text-muted)', lineHeight: '1.5' }}>AI analyzes your resume to dynamically generate personalized technical questions tailored to your experience.</p>
          </div>
          <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
            <h3 style={{ color: 'var(--primary)', marginBottom: '1rem', fontSize: '1.3rem' }}>Live Proctoring</h3>
            <p style={{ color: 'var(--text-muted)', lineHeight: '1.5' }}>Built-in multiple face tracking and tab-switching detection ensures complete interview integrity.</p>
          </div>
          <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
            <h3 style={{ color: 'var(--primary)', marginBottom: '1rem', fontSize: '1.3rem' }}>Instant Analytics</h3>
            <p style={{ color: 'var(--text-muted)', lineHeight: '1.5' }}>Recorded responses and behavioral flags are seamlessly routed to recruiters for immediate review.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
