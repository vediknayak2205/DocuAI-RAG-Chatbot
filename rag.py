
import pymupdf
import numpy as np
import faiss

from google.genai import types
from langchain_text_splitters import RecursiveCharacterTextSplitter

MAX_PAGES_PER_PDF = 500
MAX_TOTAL_PAGES = 1500
MAX_CHUNKS = 1000
MAX_PAGE_CHARS = 200000

BATCH_SIZE = 32
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150

EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSION = 768


def extract(files):
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        separators=["\n\n", "\n", ". ", " ", ""]
    )

    chunks = []
    total_pages = 0

    for name, data in files:
        try:
            doc = pymupdf.open(
                stream=data,
                filetype="pdf"
            )
        except Exception:
            raise ValueError(f"Could not open PDF: {name}")

        with doc:
            if doc.is_encrypted:
                raise ValueError(
                    f"{name} is password protected."
                )

            if len(doc) > MAX_PAGES_PER_PDF:
                raise ValueError(
                    f"{name} exceeds the page limit."
                )

            total_pages += len(doc)

            if total_pages > MAX_TOTAL_PAGES:
                raise ValueError(
                    "Total page limit exceeded."
                )

            for page_number, page in enumerate(doc, start=1):

                text = page.get_text(
                    "text",
                    sort=True
                ).strip()

                if not text:
                    continue

                if len(text) > MAX_PAGE_CHARS:
                    raise ValueError(
                        f"{name}, page {page_number}, "
                        "contains too much text."
                    )

                for chunk in splitter.split_text(text):
                    chunk = chunk.strip()

                    if not chunk:
                        continue

                    if len(chunks) >= MAX_CHUNKS:
                        raise ValueError(
                            "Document collection is too large. "
                            "Upload fewer pages."
                        )

                    chunks.append({
                        "file": name,
                        "page": page_number,
                        "text": chunk
                    })

    if not chunks:
        raise ValueError(
            "No extractable text found. "
            "Scanned PDFs require OCR."
        )

    return chunks


def embed(texts, client, task_type):

    result = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=texts,
        config=types.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=EMBEDDING_DIMENSION
        )
    )

    if not result.embeddings:
        raise RuntimeError("No embeddings returned.")

    if len(result.embeddings) != len(texts):
        raise RuntimeError("Embedding count mismatch.")

    vectors = np.ascontiguousarray(
        [item.values for item in result.embeddings],
        dtype=np.float32
    )

    if vectors.shape != (len(texts), EMBEDDING_DIMENSION):
        raise RuntimeError("Invalid embedding dimensions.")

    faiss.normalize_L2(vectors)

    return vectors


def build(chunks, client):

    if not chunks:
        raise ValueError("No document chunks to index.")

    index = faiss.IndexFlatIP(EMBEDDING_DIMENSION)

    for start in range(0, len(chunks), BATCH_SIZE):

        batch = chunks[start:start + BATCH_SIZE]

        texts = [
            chunk["text"]
            for chunk in batch
        ]

        vectors = embed(
            texts,
            client,
            "RETRIEVAL_DOCUMENT"
        )

        index.add(vectors)

    return index


def retrieve(question, chunks, index, client, k=7):

    if not chunks or index is None or index.ntotal == 0:
        return []

    question = question.strip()

    if not question:
        return []

    query_vector = embed(
        [question],
        client,
        "RETRIEVAL_QUERY"
    )

    search_count = min(
        max(k, 1),
        len(chunks),
        index.ntotal
    )

    scores, ids = index.search(
        query_vector,
        search_count
    )

    results = []

    for score, chunk_id in zip(scores[0], ids[0]):

        if chunk_id < 0 or chunk_id >= len(chunks):
            continue

        result = dict(chunks[chunk_id])
        result["score"] = float(score)

        results.append(result)

    return results
