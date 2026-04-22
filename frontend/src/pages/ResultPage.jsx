import { Link } from 'react-router-dom';

export default function ResultPage() {
  return (
    <div className="container center-screen">
      <div className="glass-panel animate-fade-in" style={{ padding: '3rem', textAlign: 'center' }}>
        <h1 className="text-gradient" style={{ marginBottom: '1rem', fontSize: '3rem' }}>
          Interview Completed!
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '1.2rem' }}>
          Thank you for completing the interview. Your recordings and answers have been submitted.
        </p>
        <Link to="/" className="btn" style={{ textDecoration: 'none' }}>
          Return Home
        </Link>
      </div>
    </div>
  );
}
