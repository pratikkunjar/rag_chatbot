# 📚 DSA RAG Chatbot

An AI-powered Retrieval-Augmented Generation (RAG) chatbot that answers Data Structures and Algorithms questions using information retrieved from a PDF knowledge base.

Built with **JavaScript, Node.js, Google Gemini, LangChain, Pinecone and Express.js**.

---

## 🚀 Overview

The DSA RAG Chatbot allows users to ask questions about Data Structures and Algorithms and receive context-aware answers based on the provided DSA PDF.

Instead of relying entirely on the language model's general knowledge, the application retrieves relevant information from a vector database and uses that information to generate answers.

The project supports both:
- **Web-based chatbot:** Interactive frontend with an Express.js backend.
- **Terminal chatbot:** Ask questions directly through the command line.

## ✨ Features

- **PDF Processing:** Loads and processes PDF documents.
- **Text Chunking:** Splits documents into manageable chunks using LangChain.
- **Vector Embeddings:** Generates 768-dimensional embeddings using Gemini Embedding 2.
- **Semantic Search:** Retrieves relevant document chunks using Pinecone.
- **Query Rewriting:** Converts follow-up questions into standalone questions.
- **Context-Aware Answers:** Generates answers using retrieved document context.
- **Chat History:** Maintains conversation history for each web chat session.
- **Responsive Interface:** Provides a browser-based chatbot interface.
- **Error Handling:** Includes request validation and timeout handling.

## 🛠️ Tech Stack

| Category | Technology |
|---|---|
| Language | JavaScript (ES Modules) |
| Runtime | Node.js |
| Frontend | HTML, CSS, JavaScript |
| Backend | Express.js |
| AI Model | Google Gemini |
| Embedding Model | gemini-embedding-2 |
| Framework | LangChain |
| Vector Database | Pinecone |
| PDF Processing | LangChain PDFLoader |
| Text Splitting | RecursiveCharacterTextSplitter |
| Environment Variables | dotenv |

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[DSA PDF] --> B[PDF Loader]
    B --> C[Text Splitter]
    C --> D[Text Chunks]
    D --> E[Gemini Embeddings]
    E --> F[Pinecone Vector Database]

    G[User Question] --> H[Query Rewriting]
    H --> I[Gemini Embeddings]
    I --> J[Semantic Search]
    F --> J
    J --> K[Relevant Context]
    K --> L[Gemini LLM]
    L --> M[Generated Answer]
    M --> N[Frontend / Terminal]
```

## 📁 Project Structure

```text
rag_chatbot/
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── Dsa.pdf
├── index.js
├── query.js
├── server.js
├── package.json
├── package-lock.json
├── .npmrc
├── .gitignore
└── README.md
```

## ⚙️ Prerequisites

Before running the project, make sure you have:

- Node.js installed.
- npm installed.
- Google Gemini API key.
- Pinecone account and API key.
- A Pinecone index configured with 768 dimensions and cosine similarity.
  
## 📥 Installation & Setup

**1. Clone the repository**

```bash
git clone https://github.com/pratikkunjar/rag_chatbot.git
```

**2. Navigate to the project directory**

```bash
cd rag_chatbot
```

**3. Install dependencies**

```bash
npm install
```

**4. Configure environment variables**

Create a `.env` file in the project root directory.

```env
GEMINI_API_KEY=your_gemini_api_key
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX_NAME=your_pinecone_index_name
CHAT_MODEL=gemini-2.5-flash
PORT=3000
```

Replace the placeholder values with your actual credentials.

Never upload your `.env` file or expose API keys publicly.

## 🔑 API Configuration

### Google Gemini

1. Visit [Google AI Studio](https://aistudio.google.com/).
2. Generate a Gemini API key.
3. Add it to your `.env` file.

The project uses:
- `gemini-embedding-2` for generating vector embeddings.
- `gemini-2.5-flash` as the default web chatbot model.

The terminal chatbot (`query.js`) currently uses `gemini-3.6-flash` for response generation and query rewriting.

### Pinecone

1. Create an account at [Pinecone](https://www.pinecone.io/).
2. Create a new index.
3. Configure the index with:

| Setting | Value |
|---|---|
| Dimensions | 768 |
| Metric | Cosine |
| Vector Type | Dense |

4. Generate your Pinecone API key.
5. Add the API key and index name to `.env`.

## 📄 PDF Indexing

The project includes `Dsa.pdf` as its knowledge source.

Run the following command to process and index the PDF:

```bash
node index.js
```

The indexing pipeline performs these operations:

1. Loads the PDF document.
2. Splits the extracted text into chunks.
3. Generates embeddings for each chunk.
4. Prepares vector records with metadata.
5. Uploads the records to Pinecone.

**Text splitting configuration:**

```javascript
chunkSize: 1000,
chunkOverlap: 200
```

The generated vectors are stored in Pinecone with document text, source and page metadata.

Note: Running the indexing script again uses the same vector ID pattern (`dsa-0`, `dsa-1`, etc.). Existing records with matching IDs will be overwritten.

## ▶️ Run the Application

### Web-Based Chatbot

Start the Express server:

```bash
node server.js
```

Open your browser:

```text
http://localhost:3000
```

### Terminal-Based Chatbot

Run:

```bash
node query.js
```

Enter your DSA question in the terminal to receive an answer.

## 🔌 API Documentation

### POST `/api/chat`

Endpoint used by the frontend to communicate with the backend.

**Request Body**

```json
{
  "sessionId": "session-123",
  "question": "What is a Binary Search Tree?"
}
```

**Successful Response**

```json
{
  "answer": "A Binary Search Tree is..."
}
```

**Error Response**

```json
{
  "error": "question is required"
}
```

The API maintains separate in-memory conversation histories using the session ID.

## 🧠 How RAG Works

The application follows a Retrieval-Augmented Generation pipeline.

**1. Document Ingestion**

The DSA PDF is loaded and divided into smaller text chunks.

**2. Embedding Generation**

Gemini converts each text chunk into a numerical vector representation.

**3. Vector Storage**

The generated vectors and associated metadata are stored in Pinecone.

**4. Query Rewriting**

The chatbot converts follow-up questions into standalone questions using the conversation history.

**5. Semantic Retrieval**

The rewritten question is converted into an embedding and compared against stored vectors.

The application retrieves the top 10 matching records.

**6. Answer Generation**

The retrieved context is passed to Gemini, which generates an answer based on the document.

If the information is unavailable in the retrieved context, the chatbot is instructed to respond:

> I could not find the answer in the provided document.

## 🔒 Security & Limitations

- API credentials are stored in environment variables.
- `.env` and `node_modules/` are excluded through `.gitignore`.
- Chat histories are stored in server memory and reset when the server restarts.
- The chatbot's answers depend on the information available in the indexed PDF.
- The project currently uses a single PDF knowledge source.

## 🔮 Future Improvements

- Support for multiple PDF documents.
- Persistent chat history using a database.
- Streaming AI responses.
- Improved document retrieval and ranking.
- User authentication.
- Deployment to a cloud platform.
- Support for additional knowledge sources.

## 👨‍💻 Author

**Prateek Kunjar**

GitHub: [@pratikkunjar](https://github.com/pratikkunjar)

---

⭐ If you find this project useful, consider giving it a star!

**Built with JavaScript, Gemini and Retrieval-Augmented Generation.**
