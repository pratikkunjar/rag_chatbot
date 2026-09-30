import * as dotenv from 'dotenv';
dotenv.config();

import readlineSync from 'readline-sync';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { Pinecone } from '@pinecone-database/pinecone';
import { GoogleGenAI } from '@google/genai';


// Gemini AI
const ai = new GoogleGenAI({});


// Chat history
const History = [];


// Query ko standalone question mein convert karna
async function transformQuery(question) {

    History.push({
        role: 'user',
        parts: [{ text: question }]
    });

    const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: History,
        config: {
            systemInstruction: `
You are a query rewriting expert.

Based on the provided chat history, rephrase the user's follow-up question into a complete, standalone question that can be understood without the chat history.

Only output the rewritten question and nothing else.
            `
        }
    });

    History.pop();

    return response.text;
}


// Main chatting function
async function chatting(question) {

    // User question ko standalone question mein convert karo
    const query = await transformQuery(question);

    console.log("Rewritten Query:", query);


    // Query ke liye embedding model
    const embeddings = new GoogleGenerativeAIEmbeddings({
        apiKey: process.env.GEMINI_API_KEY,
        model: 'gemini-embedding-2',
        outputDimensionality: 768,
    });


    // Query ko vector mein convert karo
    const queryVector = await embeddings.embedQuery(query);


    // Pinecone connection
    const pinecone = new Pinecone();

    const pineconeIndex = pinecone.Index(
        process.env.PINECONE_INDEX_NAME
    );


    // Pinecone mein similar documents search karo
    const searchResults = await pineconeIndex.query({
        topK: 10,
        vector: queryVector,
        includeMetadata: true,
    });


    // Relevant chunks ka text nikalo
    const context = searchResults.matches
        .map(match => match.metadata?.text)
        .filter(Boolean)
        .join('\n\n---\n\n');


    // Rewritten question ko chat history mein add karo
    History.push({
        role: 'user',
        parts: [{ text: query }]
    });


    // Context ke basis par answer generate karo
    const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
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
    });


    // Model ka answer history mein save karo
    History.push({
        role: 'model',
        parts: [{ text: response.text }]
    });


    // Answer display karo
    console.log('\n');
    console.log(response.text);
}


// Main function
async function main() {

    const userProblem = readlineSync.question('Ask me anything--> ');

    await chatting(userProblem);

    main();
}


main();