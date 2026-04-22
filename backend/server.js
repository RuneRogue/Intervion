require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const axios = require("axios");
const cloudinary = require("cloudinary").v2;
const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const chatbot = require("./chatbot");

const app = express();
app.use(cors());
app.use(express.json());

// Configure Multer for in-memory storage (for uploads)
const upload = multer({ storage: multer.memoryStorage() });

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Database file
const dbPath = path.join(__dirname, "db.json");
const readDB = () => JSON.parse(fs.readFileSync(dbPath, "utf-8"));
const writeDB = (data) => fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));

// Endpoint 1: Generate Questions using Ollama
app.post("/generate-questions", upload.single("resume"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Resume file required" });

    let resumeText = "";
    if (req.file.mimetype === "application/pdf") {
      const pdfData = await pdfParse(req.file.buffer);
      resumeText = pdfData.text;
    } else {
      resumeText = req.file.buffer.toString("utf-8");
    }

    const prompt = `You are a professional interviewer. 
Based on the resume below, generate exactly 3 interview questions.
Focus on: Skills, Projects, and Technologies.
Return ONLY a numbered list of exactly 3 questions. No intro, no outro, no explanations.

Resume:
${resumeText.substring(0, 3000)}`; // limit size to prevent massive context context

    // Send to local Ollama instance (running llama3)
    const ollamaRes = await axios.post("http://localhost:11434/api/generate", {
      model: "llama3",
      prompt: prompt,
      stream: false,
    });

    const aiText = ollamaRes.data.response || "";
    
    // Parse questions: match lines starting with numbers
    const questions = aiText
      .split("\n")
      .map(line => line.trim())
      .filter(line => /^\d+\./.test(line) || line.length > 10 && line.includes("?"))
      .slice(0, 3);

    // Fallback if AI didn't format properly
    const finalQuestions = questions.length === 3 
        ? questions 
        : [
            "Could you elaborate on your most significant project?",
            "What technical skills do you feel are your strongest?",
            "How do you handle technical challenges or bugs?"
          ];

    res.json({ questions: finalQuestions });
  } catch (error) {
    console.error("Error generating questions:", error?.message || error);
    res.status(500).json({ error: "Failed to generate questions" });
  }
});

// Endpoint 2: Upload Video via Cloudinary stream
app.post("/upload-video", upload.single("video"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Video file required" });

    // using a Promise to handle the stream upload to cloudinary
    const uploadToCloudinary = (buffer) => {
      return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { resource_type: "video", folder: "intervion_mvp" },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          }
        );
        stream.end(buffer);
      });
    };

    const result = await uploadToCloudinary(req.file.buffer);
    res.json({ url: result.secure_url });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ error: "Video upload failed" });
  }
});

// Endpoint 3: Save final result
app.post("/save-result", (req, res) => {
  try {
    const data = req.body; // candidateName, questions, videos (array of info), cheatFlags
    const db = readDB();
    const newEntry = {
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      ...data
    };
    db.push(newEntry);
    writeDB(db);
    res.json({ success: true, entryId: newEntry.id });
  } catch (error) {
    console.error("Save error:", error);
    res.status(500).json({ error: "Failed to save results" });
  }
});

// Endpoint 4: Get all candidates
app.get("/candidates", (req, res) => {
  try {
    const db = readDB();
    res.json(db);
  } catch (error) {
    res.status(500).json({ error: "Failed to load candidates" });
  }
});

// Chatbot Endpoints
app.post("/chat", chatbot.handleChat);
app.post("/feedback", chatbot.handleFeedback);
app.get("/unresolved", chatbot.getUnresolved);
app.post("/resolve-query", chatbot.resolveQuery);
app.delete("/discard-query/:id", chatbot.discardQuery);
app.post("/block-query/:id", chatbot.blockQuery);

const PORT = 5000;
app.listen(PORT, async () => {
  console.log(`Backend server running on port ${PORT}`);
  await chatbot.initializeKnowledgeBase();
});
