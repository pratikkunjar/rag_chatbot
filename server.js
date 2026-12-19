import * as dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { Pinecone } from '@pinecone-database/pinecone';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const CHAT_MODEL = process.env.CHAT_MODEL || 'gemini-2.5-flash';

// Same clients as query.js (created once, reused for every request)
const ai = new GoogleGenAI({});

const embeddings = new GoogleGenerativeAIEmbeddings({
    apiKey: process.env.GEMINI_API_KEY,
    model: 'gemini-embedding-2',
    outputDimensionality: 768,
});

const pinecone = new Pinecone();
const pineconeIndex = pinecone.Index(process.env.PINECONE_INDEX_NAME);

// Kisi bhi call ko 30s se zyada atakne nahi dena
const withTimeout = (promise, label, ms = 30000) =>
    Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms)
        ),
    ]);

const t0 = () => Date.now();
const step = (n, text, start) => console.log(`[${n}/5] ${text}${start ? ` (${Date.now() - start} ms)` : ''}`);

// Chat history per chat (sessionId comes from the frontend)
const sessions = new Map();


// Query ko standalone question mein convert karna (same as query.js)
async function transformQuery(History, question) {

    History.push({
        role: 'user',
        parts: [{ text: question }]
    });

    try {
        const response = await withTimeout(ai.models.generateContent({
            model: CHAT_MODEL,
            contents: History,
            config: {
                systemInstruction: `
You are a query rewriting expert.

Based on the provided chat history, rephrase the user's follow-up question into a complete, standalone question that can be understood without the chat history.

Only output the rewritten question and nothing else.
                `
            }
        }), 'Gemini (query rewrite)');

        return response.text;
    } finally {
        History.pop();
    }
}


// Main chatting function (same flow as query.js, returns answer instead of console.log)
async function chatting(History, question) {

    let t = t0();
    step(1, 'Rewriting query...');
    const query = await transformQuery(History, question);
    step(1, `Rewritten: "${query}"`, t);

    t = t0();
    step(2, 'Embedding query...');
    const queryVector = await withTimeout(embeddings.embedQuery(query), 'Embedding');
    step(2, 'Embedding done', t);

    t = t0();
    step(3, 'Searching Pinecone...');
    const searchResults = await withTimeout(pineconeIndex.query({
        topK: 10,
        vector: queryVector,
        includeMetadata: true,
    }), 'Pinecone');
    step(3, `Pinecone matches: ${searchResults.matches.length}`, t);

    const context = searchResults.matches
        .map(match => match.metadata?.text)
        .filter(Boolean)
        .join('\n\n---\n\n');

    History.push({
        role: 'user',
        parts: [{ text: query }]
    });

    t = t0();
    step(4, 'Generating answer...');
    const response = await withTimeout(ai.models.generateContent({
        model: CHAT_MODEL,
        contents: History,
        config: {
            systemInstruction: `
You are a Data Structure and Algorithm Expert.

You will be given a context containing relevant information from the user's document.

Answer the user's question ONLY using the provided context.

If the answer is not available in the context, say:
"I could not find the answer in the provided document."

Keep your answers clear, concise, and educational.

Context:
${context}
            `
        }
    }), 'Gemini (answer)');
    step(5, 'Answer ready', t);

    History.push({
        role: 'model',
        parts: [{ text: response.text }]
    });

    return response.text;
}


const app = express();
app.use(cors());
app.use(express.json());

// Frontend bhi isi server se serve hoga: http://localhost:3000
app.use(express.static(path.join(__dirname, 'frontend')));

app.post('/api/chat', async (req, res) => {
    const { sessionId, question } = req.body || {};

    if (typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'question is required' });
    }

    const id = String(sessionId || 'default');
    if (!sessions.has(id)) sessions.set(id, []);
    const History = sessions.get(id);
    const lengthBefore = History.length;

    try {
        const answer = await chatting(History, question.trim());
        res.json({ answer });
    } catch (err) {
        // Failed request ka adhura history hata do
        History.length = lengthBefore;
        console.error('Chat error:', err);
        res.status(500).json({ error: err.message || 'Something went wrong' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
