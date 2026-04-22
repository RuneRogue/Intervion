import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import { auth } from '../firebase';

export default function ResumePage() {
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (auth.currentUser?.displayName) {
      setName(auth.currentUser.displayName);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const email = auth.currentUser?.email;
    if (!name || !email || !file) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('resume', file);

      // Call backend to generate AI questions
      const response = await axios.post('http://localhost:5000/generate-questions', formData);
      const questions = response.data.questions;
      
      const candidateId = uuidv4();
      
      // Store session data locally
      sessionStorage.setItem('candidateId', candidateId);
      sessionStorage.setItem('candidateName', name);
      sessionStorage.setItem('candidateEmail', email);
      sessionStorage.setItem('questions', JSON.stringify(questions));

      navigate(`/interview/${candidateId}`);
    } catch (error) {
      console.error('Error:', error);
      alert('Failed to process resume/generate questions.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container center-screen">
      <div className="glass-panel animate-fade-in" style={{ padding: '3rem', maxWidth: '500px', width: '100%' }}>
        <h1 className="text-gradient" style={{ marginBottom: '1rem', fontSize: '2.5rem' }}>Welcome to Intervion</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>
          Upload your resume and the AI will craft personalized interview questions.
        </p>

        <form onSubmit={handleSubmit}>
          <div>
            <label style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '600' }}>Full Name</label>
            <input 
              type="text" 
              placeholder="John Doe" 
              value={name} 
              onChange={e => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '600' }}>Email Address (Verified)</label>
            <input 
              type="email" 
              value={auth.currentUser?.email || ''} 
              disabled
              style={{ background: 'var(--bg-main)', cursor: 'not-allowed', color: 'var(--text-muted)' }}
            />
          </div>
          <div>
            <label style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: '600' }}>Resume (PDF or Text)</label>
            <input 
              type="file" 
              accept=".pdf,.txt"
              onChange={e => setFile(e.target.files[0])}
              required
            />
          </div>
          <button type="submit" className="btn" style={{ width: '100%', marginTop: '1rem' }} disabled={loading}>
            {loading ? 'Analyzing Resume...' : 'Start Interview'}
          </button>
        </form>
      </div>
    </div>
  );
}
