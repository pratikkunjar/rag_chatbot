
// PDF load karne ka Phase 1

import * as dotenv from 'dotenv';
dotenv.config();

import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { Pinecone } from '@pinecone-database/pinecone';


async function indexDocument() {

    // PDF ka path
    const PDF_PATH = './Dsa.pdf';

    // PDF load karo
    const pdfLoader = new PDFLoader(PDF_PATH);
    const rawDocs = await pdfLoader.load();

    console.log("PDF loaded");


    // PDF ko chunks mein todna
    const textSplitter = new RecursiveCharacterTextSplitter({
        chunkSize: 1000,
        chunkOverlap: 200,
    });

    const chunkedDocs = await textSplitter.splitDocuments(rawDocs);

    console.log("Chunking Completed");


    // Embedding model
    const embeddings = new GoogleGenerativeAIEmbeddings({
      apiKey: process.env.GEMINI_API_KEY,
      model: 'gemini-embedding-2',
      outputDimensionality: 768,
    });

    console.log("Embedding model configured");

    const testEmbedding = await embeddings.embedQuery("Hello world");

    console.log("Embedding dimension:", testEmbedding.length);


    // Pinecone configure
    const pinecone = new Pinecone();

    const pineconeIndex = pinecone.Index(
        process.env.PINECONE_INDEX_NAME
    );

    console.log("Pinecone configured");


    // Chunks ka text nikalo
    const texts = chunkedDocs.map(doc => doc.pageContent);

    const vectors = [];

    for (const text of texts) {
        const vector = await embeddings.embedQuery(text);
        vectors.push(vector);
    }

    console.log("Embeddings generated:", vectors.length);
    console.log("First vector dimension:", vectors[0].length);

   // Pinecone ke format mein data prepare karo
   const records = chunkedDocs.map((doc, i) => ({
    id: `dsa-${i}`,
    values: vectors[i],
    metadata: {
        text: doc.pageContent,
        source: doc.metadata?.source || "Dsa.pdf",
        page: doc.metadata?.loc?.pageNumber || 0
    }
}));

    // Pinecone mein upload
    await pineconeIndex.upsert(records);

    console.log("Data Stored successfully");
    }


// Function run karo
indexDocument();