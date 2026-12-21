# DocuAI — AI Document Chatbot

A Flask-based retrieval-augmented generation prototype for asking questions about PDFs with page-level source references.

## Architecture
PDF → PyMuPDF → LangChain chunking → MiniLM embeddings → FAISS cosine similarity → Gemini → answer and retrieved excerpts.

## Local setup (Python 3.11)
1. `python -m venv .venv`
2. Windows: `.venv\Scripts\activate` (macOS/Linux: `source .venv/bin/activate`)
3. `pip install -r requirements.txt`
4. Copy `.env.example` to `.env`. Obtain a Gemini API key from https://aistudio.google.com/apikey and set it. Generate a random secret with `python -c "import secrets; print(secrets.token_hex(32))"`.
5. `python app.py` and open http://127.0.0.1:5000.
6. Upload text-based PDFs and ask questions. First indexing downloads the embedding model.

## Tests
`python -m unittest discover -s tests`

## GitHub and deployment
Create an empty GitHub repository and run `git init`, `git add .`, `git commit -m "Initial DocuAI implementation"`, `git branch -M main`, `git remote add origin YOUR_REPOSITORY_URL`, `git push -u origin main`. On Render create a Blueprint from the repository or a Python web service using the commands in render.yaml. Set GEMINI_API_KEY privately. Local embeddings may exceed free-instance memory; use a larger instance if needed. Model availability and API quotas vary.

## Limitations and privacy
Text PDFs only; no OCR. In-memory indexes expire after an hour and are lost on restart. Chat history is browser-page-only and exportable; questions are independent, not conversational follow-ups. Retrieved excerpts and questions are sent to Gemini; do not upload sensitive data. Citations are model-generated and should be checked against retrieved excerpts. This demo has no account authentication or production-grade abuse prevention; restrict access before public deployment with a paid API key. No live deployment or benchmark is claimed.
