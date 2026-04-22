require('dotenv').config();
const axios = require('axios');
async function test() {
  try {
    await axios.post('https://api.groq.com/openai/v1/chat/completions', {
      model: 'llama3-8b-8192',
      messages: [{ role: 'user', content: 'test' }],
      stream: true,
      temperature: 0.1
    }, {
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      responseType: 'stream'
    });
    console.log("Success");
  } catch (err) {
    let raw = "";
    err.response.data.on('data', chunk => raw += chunk.toString());
    err.response.data.on('end', () => console.log("ERROR:", raw));
  }
}
test();
