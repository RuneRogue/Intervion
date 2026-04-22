import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { auth } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import LandingPage from './pages/LandingPage';
import ChatWidget from './components/ChatWidget';
import LoginPage from './pages/LoginPage';
import ResumePage from './pages/ResumePage';
import InterviewPage from './pages/InterviewPage';
import ResultPage from './pages/ResultPage';
import AdminPage from './pages/AdminPage';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
  };

  if (loading) return <div className="center-screen">Loading...</div>;

  return (
    <Router>
      <header className="app-header">
        <Link to="/" style={{ textDecoration: 'none' }}>
          <div className="logo text-gradient">Intervion</div>
        </Link>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          {user?.email === 'admin@gmail.com' && (
            <Link to="/admin" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontWeight: '600' }}>Admin</Link>
          )}
          {user && (
            <button onClick={handleLogout} className="btn btn-outline" style={{ padding: '8px 16px', fontSize: '0.9rem' }}>
              Logout
            </button>
          )}
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={!user ? <LoginPage /> : (user.email === 'admin@gmail.com' ? <Navigate to="/admin" /> : <Navigate to="/apply" />)} />
          <Route path="/apply" element={user ? <ResumePage /> : <Navigate to="/login" />} />
          <Route path="/interview/:id" element={user ? <InterviewPage /> : <Navigate to="/login" />} />
          <Route path="/result/:id" element={user ? <ResultPage /> : <Navigate to="/login" />} />
          <Route path="/admin" element={user?.email === 'admin@gmail.com' ? <AdminPage /> : <Navigate to="/" />} />
        </Routes>
      </main>
      <ChatWidget />
    </Router>
  );
}

export default App;
