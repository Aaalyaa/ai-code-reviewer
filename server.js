require('dotenv').config();
const express = require('express');
const { GoogleGenAI } = require('@google/genai');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Daftar model gratis di OpenRouter (jika nomor 1 sibuk, otomatis pindah ke berikutnya)
const OPENROUTER_MODELS = [
  'openrouter/free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'qwen/qwen-2.5-coder-32b-instruct:free',
  'mistralai/mistral-small-3.1-24b-instruct:free'
];

app.post('/api/review', async (req, res) => {
  const { codeInput } = req.body;

  if (!codeInput) {
    return res.status(400).json({ error: 'Kode tidak boleh kosong!' });
  }

  const prompt = `
Kamu adalah Asisten Dosen Teknik Informatika yang ramah dan to-the-point.
Tugasmu menganalisis potongan kode berikut dari mahasiswa semester 1.
Berikan respon dalam format HTML sederhana (gunakan tag <p>, <ul>, <li>, <strong>, <code>) tanpa markdown backticks (\`\`\`), dengan struktur:
1. <strong>Ringkasan Fungsi:</strong> Jelaskan singkat apa yang dilakukan kode ini.
2. <strong>Potensi Bug / Perbaikan:</strong> Sebutkan jika ada error atau cara penulisan yang lebih rapi.
3. <strong>Tips Singkat:</strong> 1 saran best practice.

Kode mahasiswa:
${codeInput}
`;

  // 1. Jalur Utama: OpenRouter API
  for (const modelName of OPENROUTER_MODELS) {
    try {
      const orResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          // Header opsional yang direkomendasikan OpenRouter untuk identifikasi aplikasi
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'AI Code Reviewer Webinar Demo'
        },
        body: JSON.stringify({
          model: modelName,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.5
        })
      });

      if (orResponse.ok) {
        const data = await orResponse.json();
        const replyText = data.choices?.[0]?.message?.content;
        if (replyText) {
          return res.json({
            result: replyText,
            modelUsed: `OpenRouter (${data.model || modelName})`
          });
        }
      }
      console.warn(`OpenRouter model ${modelName} gagal (status ${orResponse.status}), mencoba model berikutnya...`);
    } catch (err) {
      console.warn(`Error koneksi OpenRouter (${modelName}):`, err.message);
    }
  }

  // 2. Jalur Cadangan Terakhir: Gemini API
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return res.json({
      result: response.text,
      modelUsed: 'Gemini (Fallback)'
    });
  } catch (geminiError) {
    console.error('Semua provider gagal:', geminiError.message);
    return res.status(503).json({
      error: 'Semua server AI sedang padat saat ini. Silakan klik Analisis ulang beberapa detik lagi.'
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});