const fs = require('fs');
const path = require('path');
const axios = require('axios');

let extractor = null;

async function initExtractor() {
  if (!extractor) {
    const { pipeline } = await import('@xenova/transformers');
    extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  }
  return extractor;
}

function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0, normA = 0, normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function getEmbedding(text) {
  const ex = await initExtractor();
  const output = await ex(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

const paths = {
  knowledge: path.join(__dirname, 'chatbot', 'knowledge.json'),
  feedback: path.join(__dirname, 'chatbot', 'feedback.json'),
  improved: path.join(__dirname, 'chatbot', 'improved_answers.json'),
  unresolved: path.join(__dirname, 'chatbot', 'unresolved_queries.json'),
  blocked: path.join(__dirname, 'chatbot', 'blocked_topics.json'),
};

function readJSON(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')); } catch { return []; }
}
function writeJSON(p, data) {
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
}

async function initializeKnowledgeBase() {
  const kb = readJSON(paths.knowledge);
  let updated = false;
  for (let item of kb) {
    if (!item.embedding) {
      item.embedding = await getEmbedding(`Q: ${item.question}\nA: ${item.answer}`);
      updated = true;
    }
  }
  if (updated) writeJSON(paths.knowledge, kb);
  console.log("Knowledge base initialized.");
}

async function retrieveSimilar(queryEmb, datasetPath, topK = 3) {
  const dataset = readJSON(datasetPath);
  if (dataset.length === 0) return [];
  
  const scored = dataset.map(item => ({
    ...item,
    score: cosineSimilarity(queryEmb, item.embedding || [])
  })).filter(item => !isNaN(item.score));
  
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

async function handleChat(req, res) {
  try {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error: "Message required" });

    const queryEmb = await getEmbedding(message);

    // STEP 0: Block Check — instantly reject off-topic/blocked questions
    const blockedTopics = readJSON(paths.blocked);
    for (const blocked of blockedTopics) {
      if (blocked.embedding) {
        const sim = cosineSimilarity(queryEmb, blocked.embedding);
        if (sim > 0.82) {
          console.log("Decision Layer: Blocked topic detected, rejecting silently.");
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');
          res.write(`data: ${JSON.stringify({ text: "I'm only able to assist with questions related to the Intervion AI Interview Platform. That topic is outside my scope!" })}\n\n`);
          res.write(`data: [DONE]\n\n`);
          return res.end();
        }
      }
    }

    // STEP 1: Decision Layer - Check Improved Answers Cache
    const topImproved = await retrieveSimilar(queryEmb, paths.improved, 1);
    if (topImproved.length > 0 && topImproved[0].score > 0.85) {
      console.log("Decision Layer: Using Verified Improved Answer");
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.write(`data: ${JSON.stringify({ text: topImproved[0].best_answer })}\n\n`);
      res.write(`data: [DONE]\n\n`);
      return res.end();
    }

    // STEP 2: RAG Retrieval (Restored to Top 3 for full context)
    const topContexts = await retrieveSimilar(queryEmb, paths.knowledge, 3);
    const contextText = topContexts.map(c => `Q: ${c.question}\nA: ${c.answer}`).join("\n\n");

    const prompt = `Use the following context to answer the user's question about the Intervion platform.
Context:
${contextText}

User Question:
${message}`;

    // STEP 3: Call Fine-Tuned Model via Groq Cloud API with Streaming
    const groqPayload = {
      model: "llama-3.1-8b-instant", // Groq's blazing fast LLaMA-3.1-8B
      messages: [
        { role: "system", content: "You are a helpful AI Support Assistant for the Intervion platform. You must answer concisely based on the context. If you cannot answer based on the context, you MUST respond exactly with: UNRESOLVED_QUERY: I do not have enough information to answer this." },
        { role: "user", content: prompt }
      ],
      stream: true,
      temperature: 0.1
    };

    const groqRes = await axios.post("https://api.groq.com/openai/v1/chat/completions", groqPayload, {
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      responseType: 'stream'
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    let fullReply = "";
    let isBuffering = true;

    groqRes.data.on('data', chunk => {
      try {
        const lines = chunk.toString().split('\n').filter(l => l.trim() && l.startsWith('data: '));
        for (const line of lines) {
          const dataStr = line.slice(6);
          if (dataStr === '[DONE]') continue;

          const data = JSON.parse(dataStr);
          const textChunk = data.choices[0]?.delta?.content || "";
          if (!textChunk) continue;

          fullReply += textChunk;

          if (isBuffering) {
            const trimmed = fullReply.trimStart();
            if (trimmed.length === 0) continue;
            
            if ("UNRESOLVED".startsWith(trimmed) || trimmed.startsWith("UNRESOLVED")) {
              // It is matching the fallback string exactly so far. Keep buffering and SUPPRESS stream.
              continue;
            } else {
              // It deviated! It's a real answer. Flush instantly to eliminate latency.
              isBuffering = false;
              res.write(`data: ${JSON.stringify({ text: fullReply })}\n\n`);
            }
          } else {
            res.write(`data: ${JSON.stringify({ text: textChunk })}\n\n`);
          }
        }
      } catch (e) {}
    });

    groqRes.data.on('end', async () => {
      if (fullReply.includes("UNRESOLVED")) {
        const unresolved = readJSON(paths.unresolved);
        
        // Ensure legacy unresolved items have embeddings
        let updatedUnresolved = false;
        for (let item of unresolved) {
          if (!item.embedding) {
            item.embedding = await getEmbedding(item.question);
            updatedUnresolved = true;
          }
        }
        if (updatedUnresolved) writeJSON(paths.unresolved, unresolved);

        const similarUnresolved = await retrieveSimilar(queryEmb, paths.unresolved, 1);
        
        if (similarUnresolved.length > 0 && similarUnresolved[0].score > 0.85) {
          const existing = unresolved.find(u => u.id === similarUnresolved[0].id);
          if (existing) {
            existing.frequency = (existing.frequency || 1) + 1;
          }
        } else {
          unresolved.push({ 
            id: Date.now().toString(), 
            question: message, 
            status: "unresolved", 
            frequency: 1, 
            timestamp: new Date().toISOString(),
            embedding: queryEmb
          });
        }
        writeJSON(paths.unresolved, unresolved);
        res.write(`data: ${JSON.stringify({ text: "I'm sorry, I don't have enough information to answer that accurately. I've flagged this question for our human support team to review." })}\n\n`);
      }
      res.write(`data: [DONE]\n\n`);
      res.end();
    });

  } catch (err) {
    console.error("Chat error:", err);
    res.write(`data: ${JSON.stringify({ text: "Error connecting to server." })}\n\n`);
    res.write(`data: [DONE]\n\n`);
    res.end();
  }
}

async function handleFeedback(req, res) {
  try {
    const { question, response, feedback } = req.body;
    if (!question || !response || !feedback) return res.status(400).json({ error: "Invalid feedback payload" });

    // Log raw feedback
    const fb = readJSON(paths.feedback);
    fb.push({ question, response, feedback, timestamp: new Date().toISOString() });
    writeJSON(paths.feedback, fb);

    const emb = await getEmbedding(question);

    if (feedback === 'positive') {
      const imp = readJSON(paths.improved);
      const exists = imp.find(i => i.question === question);
      if (exists) {
        exists.score = (exists.score || 0) + 1;
      } else {
        imp.push({ question, best_answer: response, score: 1, verified: false, embedding: emb });
      }
      writeJSON(paths.improved, imp);
    } 
    else if (feedback === 'negative') {
      // Decrement score if in improved
      const imp = readJSON(paths.improved);
      const impIdx = imp.findIndex(i => i.question === question);
      if (impIdx > -1) {
        imp[impIdx].score -= 1;
        writeJSON(paths.improved, imp);
      }

      // Flag for human review (Group Semantically)
      const unresolved = readJSON(paths.unresolved);
      
      let updatedUnresolved = false;
      for (let item of unresolved) {
        if (!item.embedding) {
          item.embedding = await getEmbedding(item.question);
          updatedUnresolved = true;
        }
      }
      if (updatedUnresolved) writeJSON(paths.unresolved, unresolved);

      const similarUnresolved = await retrieveSimilar(emb, paths.unresolved, 1);
      
      if (similarUnresolved.length > 0 && similarUnresolved[0].score > 0.85) {
        const existing = unresolved.find(u => u.id === similarUnresolved[0].id);
        if (existing) {
          existing.frequency = (existing.frequency || 1) + 1;
        }
      } else {
        unresolved.push({ 
          id: Date.now().toString(), 
          question, 
          status: "unresolved", 
          frequency: 1, 
          timestamp: new Date().toISOString(),
          embedding: emb
        });
      }
      writeJSON(paths.unresolved, unresolved);
    }

    res.json({ success: true });
  } catch (err) {
    console.error("Feedback error:", err);
    res.status(500).json({ error: "Failed to process feedback" });
  }
}

function getUnresolved(req, res) {
  const unresolved = readJSON(paths.unresolved);
  res.json(unresolved);
}

async function resolveQuery(req, res) {
  try {
    const { id, answer } = req.body;
    let unresolved = readJSON(paths.unresolved);
    const queryItem = unresolved.find(u => u.id === id);
    
    if (!queryItem) return res.status(404).json({ error: "Query not found" });

    const question = queryItem.question;
    const emb = await getEmbedding(`Q: ${question}\nA: ${answer}`);

    // 1. Add to improved answers (High Score)
    const imp = readJSON(paths.improved);
    const impExists = imp.find(i => i.question === question);
    if (impExists) {
      impExists.best_answer = answer;
      impExists.score = 5;
      impExists.verified = true;
      impExists.embedding = emb;
    } else {
      imp.push({ question, best_answer: answer, score: 5, verified: true, embedding: emb });
    }
    writeJSON(paths.improved, imp);

    // 2. Add to knowledge base for general RAG
    const kb = readJSON(paths.knowledge);
    kb.push({ question, answer, embedding: emb });
    writeJSON(paths.knowledge, kb);

    // 3. Remove from unresolved
    unresolved = unresolved.filter(u => u.id !== id);
    writeJSON(paths.unresolved, unresolved);

    res.json({ success: true });
  } catch (err) {
    console.error("Resolve error:", err);
    res.status(500).json({ error: "Failed to resolve query" });
  }
}


// Discard an irrelevant unresolved query (admin only)
async function discardQuery(req, res) {
  try {
    const { id } = req.params;
    let unresolved = readJSON(paths.unresolved);
    const before = unresolved.length;
    unresolved = unresolved.filter(u => u.id !== id);
    if (unresolved.length === before) {
      return res.status(404).json({ error: "Query not found" });
    }
    writeJSON(paths.unresolved, unresolved);
    res.json({ success: true });
  } catch (err) {
    console.error("Discard error:", err);
    res.status(500).json({ error: "Failed to discard query" });
  }
}

// Block a query topic so similar questions are silently rejected in the future
async function blockQuery(req, res) {
  try {
    const { id } = req.params;
    let unresolved = readJSON(paths.unresolved);
    const target = unresolved.find(u => u.id === id);
    if (!target) return res.status(404).json({ error: "Query not found" });

    // Ensure it has an embedding
    if (!target.embedding) {
      target.embedding = await getEmbedding(target.question);
    }

    // Save to blocked topics
    const blocked = readJSON(paths.blocked);
    blocked.push({
      id: target.id,
      question: target.question,
      embedding: target.embedding,
      blockedAt: new Date().toISOString()
    });
    writeJSON(paths.blocked, blocked);

    // Remove from unresolved
    unresolved = unresolved.filter(u => u.id !== id);
    writeJSON(paths.unresolved, unresolved);

    res.json({ success: true });
  } catch (err) {
    console.error("Block error:", err);
    res.status(500).json({ error: "Failed to block query" });
  }
}

module.exports = {
  initializeKnowledgeBase,
  handleChat,
  handleFeedback,
  getUnresolved,
  resolveQuery,
  discardQuery,
  blockQuery
};
