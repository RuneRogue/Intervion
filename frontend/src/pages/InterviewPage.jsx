import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as faceapi from 'face-api.js';
import axios from 'axios';

export default function InterviewPage() {
  const [questions, setQuestions] = useState([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [videoURLs, setVideoURLs] = useState([]);
  const [uploading, setUploading] = useState(false);

  // Cheating Flags (useRef to avoid stale closures in callbacks)
  const flagsRef = useRef({
    tabSwitch: false,
    faceMissing: false,
    multipleFaces: false
  });

  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunks = useRef([]);
  const detectionIntervalRef = useRef(null);
  const streamRef = useRef(null);

  const navigate = useNavigate();
  const candidateId = sessionStorage.getItem('candidateId');
  const candidateName = sessionStorage.getItem('candidateName');
  const candidateEmail = sessionStorage.getItem('candidateEmail');

  useEffect(() => {
    if (!candidateId) {
      navigate('/');
      return;
    }
    const qStorage = JSON.parse(sessionStorage.getItem('questions') || '[]');
    setQuestions(qStorage);

    // Initialize Models and Camera
    async function init() {
      try {
        await faceapi.nets.ssdMobilenetv1.loadFromUri('/models');
        setIsModelLoaded(true);

        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setLoading(false);
      } catch (err) {
        console.error('Camera or Model error:', err);
        alert('Camera/Microphone access is required. Please grant permission and refresh.');
      }
    }
    init();

    // Tab Switching detection
    const handleVisibilityChange = () => {
      if (document.hidden) flagsRef.current.tabSwitch = true;
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (videoRef.current && videoRef.current.srcObject) {
        // Stop camera
        videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      }
    };
  }, [navigate, candidateId]);

  useEffect(() => {
    if (!loading && isModelLoaded && videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current.width = videoRef.current.videoWidth;
        videoRef.current.height = videoRef.current.videoHeight;
      };
    }
  }, [loading, isModelLoaded]);

  const startRecording = () => {
    setIsRecording(true);
    recordedChunks.current = [];
    const stream = videoRef.current.srcObject || streamRef.current;
    const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) recordedChunks.current.push(event.data);
    };

    mediaRecorder.onstop = uploadCurrentVideo;
    mediaRecorderRef.current = mediaRecorder;
    mediaRecorder.start();

    // Start Face Detection loop
    let missingCount = 0;
    detectionIntervalRef.current = setInterval(async () => {
      if (!videoRef.current || !isModelLoaded) return;
      if (!videoRef.current.width || videoRef.current.width === 0) {
        videoRef.current.width = videoRef.current.videoWidth || 640;
        videoRef.current.height = videoRef.current.videoHeight || 480;
      }
      try {
        const detections = await faceapi.detectAllFaces(
          videoRef.current, 
          new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 })
        );
        
        if (detections.length === 0) {
          missingCount++;
          if (missingCount >= 2) {
            flagsRef.current.faceMissing = true; // Flag if missing for ~4 seconds
          }
        } else {
          missingCount = 0; // Reset counter when face is seen
          if (detections.length > 1) {
            flagsRef.current.multipleFaces = true;
          }
        }
      } catch (err) {
        console.error("Face detection error:", err);
      }
    }, 2000); // Check every 2 seconds
  };

  const stopRecording = () => {
    setIsRecording(false);
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
    }
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
    }
  };

  const uploadCurrentVideo = async () => {
    setUploading(true);
    const blob = new Blob(recordedChunks.current, { type: 'video/webm' });
    const formData = new FormData();
    formData.append('video', blob, `q${currentQIndex}.webm`);

    try {
      const res = await axios.post('http://localhost:5000/upload-video', formData);
      const updatedURLs = [...videoURLs, res.data.url];
      setVideoURLs(updatedURLs);
      
      handleNext(updatedURLs);
    } catch (err) {
      console.error('Upload Error', err);
      alert('Failed to upload video');
    } finally {
      setUploading(false);
    }
  };

  const handleNext = async (currentURLs) => {
    if (currentQIndex < questions.length - 1) {
      setCurrentQIndex(currentQIndex + 1);
    } else {
      // Finish Interview
      try {
        await axios.post('http://localhost:5000/save-result', {
          candidateId,
          candidateName,
          candidateEmail: candidateEmail,
          questions: questions,
          videoURLs: currentURLs,
          flags: flagsRef.current
        });
        navigate(`/result/${candidateId}`);
      } catch (err) {
        alert('Failed to save interview results.');
      }
    }
  };

  if (loading) return <div className="center-screen"><h3>Initializing Camera...</h3></div>;
  if (!isModelLoaded) return <div className="center-screen"><h3>Loading AI Models...</h3></div>;

  const isLastQuestion = currentQIndex === questions.length - 1;

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="glass-panel" style={{ padding: '2rem' }}>
        <h2 className="text-secondary">Question {currentQIndex + 1} of {questions.length}</h2>
        <h3 style={{ marginTop: '1rem', fontSize: '1.5rem', lineHeight: '1.4' }}>
          {questions[currentQIndex]}
        </h3>
      </div>

      <div className="video-container" style={{ margin: '0 auto' }}>
        <video 
          ref={videoRef} 
          autoPlay 
          muted 
          playsInline 
          onLoadedMetadata={(e) => {
            e.target.width = e.target.videoWidth;
            e.target.height = e.target.videoHeight;
          }}
        />
        {isRecording && (
          <div className="overlay-status">
            <span className="badge recording">● REC</span>
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: '1rem' }}>
        {!isRecording ? (
          <button 
            className="btn" 
            onClick={startRecording} 
            disabled={uploading}
            style={{ fontSize: '1.2rem', padding: '15px 40px' }}
          >
            {uploading ? 'Uploading Video...' : 'Start Answering'}
          </button>
        ) : (
          <button 
            className="btn btn-danger" 
            onClick={stopRecording}
            style={{ fontSize: '1.2rem', padding: '15px 40px' }}
          >
            Stop Recording
          </button>
        )}
      </div>
    </div>
  );
}
