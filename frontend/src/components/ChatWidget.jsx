import { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'bot', content: "Hi! I'm the Intervion Support Bot. How can I help you today?" }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!input.trim()) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsTyping(true);

    try {
      const response = await fetch('http://localhost:5000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage })
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let botResponse = "";
      
      setMessages(prev => [...prev, { role: 'bot', content: "", contextQuestion: userMessage }]);
      setIsTyping(false); // We start streaming immediately

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(l => l.trim());
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            if (dataStr === '[DONE]') {
              // Finished
            } else {
              try {
                const parsed = JSON.parse(dataStr);
                if (parsed.text) {
                  botResponse += parsed.text;
                  setMessages(prev => {
                    const newMsgs = [...prev];
                    newMsgs[newMsgs.length - 1].content = botResponse;
                    return newMsgs;
                  });
                }
              } catch (e) {}
            }
          }
        }
      }
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: 'bot', content: "Sorry, I'm having trouble connecting to the server right now." }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleFeedback = async (msgIndex, feedbackType) => {
    const msg = messages[msgIndex];
    if (msg.feedbackGiven) return;

    // Optimistically update UI
    const updatedMessages = [...messages];
    updatedMessages[msgIndex] = { ...msg, feedbackGiven: feedbackType };
    setMessages(updatedMessages);

    try {
      await axios.post('http://localhost:5000/feedback', {
        question: msg.contextQuestion,
        response: msg.content,
        feedback: feedbackType
      });
    } catch (err) {
      console.error("Failed to submit feedback", err);
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'fixed',
          bottom: '20px',
          right: '20px',
          width: '60px',
          height: '60px',
          borderRadius: '30px',
          backgroundColor: 'var(--primary)',
          color: 'white',
          border: 'none',
          boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '24px',
          zIndex: 1000,
          transition: 'transform 0.2s'
        }}
      >
        {isOpen ? '✕' : '💬'}
      </button>

      {/* Chat Window */}
      {isOpen && (
        <div style={{
          position: 'fixed',
          bottom: '90px',
          right: '20px',
          width: '350px',
          height: '500px',
          backgroundColor: 'white',
          borderRadius: '12px',
          boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 1000,
          overflow: 'hidden',
          border: '1px solid var(--border-light)'
        }}>
          {/* Header */}
          <div style={{
            padding: '15px 20px',
            backgroundColor: 'var(--primary)',
            color: 'white',
            fontWeight: '600',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <span>Support Chat</span>
            <span style={{ fontSize: '12px', opacity: 0.8 }}>AI Assistant</span>
          </div>

          {/* Messages Area */}
          <div style={{
            flex: 1,
            padding: '15px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            backgroundColor: '#f8fafc'
          }}>
            {messages.map((msg, idx) => (
              <div key={idx} style={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '85%'
              }}>
                <div style={{
                  backgroundColor: msg.role === 'user' ? 'var(--primary)' : 'white',
                  color: msg.role === 'user' ? 'white' : 'var(--text-main)',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  borderBottomRightRadius: msg.role === 'user' ? '2px' : '12px',
                  borderBottomLeftRadius: msg.role === 'bot' ? '2px' : '12px',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  border: msg.role === 'bot' ? '1px solid var(--border-light)' : 'none',
                  fontSize: '0.95rem',
                  lineHeight: '1.4'
                }}>
                  <div className="markdown-body" style={{ margin: 0 }}>
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                </div>
                
                {/* Feedback Buttons for Bot Responses (except greeting) */}
                {msg.role === 'bot' && msg.contextQuestion && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '4px', marginLeft: '4px' }}>
                    {!msg.feedbackGiven ? (
                      <>
                        <button 
                          onClick={() => handleFeedback(idx, 'positive')}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: 'var(--text-muted)' }}
                        >👍 Helpful</button>
                        <button 
                          onClick={() => handleFeedback(idx, 'negative')}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: 'var(--text-muted)' }}
                        >👎 Not helpful</button>
                      </>
                    ) : (
                      <span style={{ fontSize: '12px', color: 'var(--success)' }}>
                        {msg.feedbackGiven === 'positive' ? 'Thanks for the feedback!' : 'We will improve this.'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
            
            {isTyping && (
              <div style={{ alignSelf: 'flex-start', backgroundColor: 'white', padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--border-light)' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Typing...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <form onSubmit={handleSend} style={{
            display: 'flex',
            padding: '10px',
            borderTop: '1px solid var(--border-light)',
            backgroundColor: 'white'
          }}>
            <input 
              type="text" 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              style={{
                flex: 1,
                padding: '10px 12px',
                border: '1px solid var(--border-light)',
                borderRadius: '20px',
                outline: 'none',
                fontFamily: 'inherit'
              }}
            />
            <button 
              type="submit"
              disabled={isTyping || !input.trim()}
              style={{
                background: 'none',
                border: 'none',
                color: input.trim() ? 'var(--primary)' : 'var(--text-muted)',
                fontWeight: '600',
                padding: '0 15px',
                cursor: input.trim() ? 'pointer' : 'default'
              }}
            >
              Send
            </button>
          </form>
        </div>
      )}
    </>
  );
}
