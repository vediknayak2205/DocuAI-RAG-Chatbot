
import fitz
import numpy as np
import faiss

from langchain_text_splitters import RecursiveCharacterTextSplitter


MAX_PAGES_PER_PDF = 500
MAX_TOTAL_PAGES = 1500
MAX_CHUNKS = 15000
MAX_PAGE_CHARS = 200000
BATCH_SIZE = 32

CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150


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
            doc = fitz.open(
                stream=data,
                filetype="pdf"
            )

        except Exception:
            raise ValueError(
                f"Could not open PDF: {name}"
            )

        with doc:

            if doc.is_encrypted:
                raise ValueError(
                    f"{name} is password protected. "
                    "Please upload an unlocked PDF."
                )

            if len(doc) > MAX_PAGES_PER_PDF:
                raise ValueError(
                    f"{name} exceeds the "
                    f"{MAX_PAGES_PER_PDF}-page limit."
                )

            total_pages += len(doc)

            if total_pages > MAX_TOTAL_PAGES:
                raise ValueError(
                    f"Total pages cannot exceed "
                    f"{MAX_TOTAL_PAGES} per upload."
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

                page_chunks = splitter.split_text(text)

                for chunk in page_chunks:

                    chunk = chunk.strip()

                    if not chunk:
                        continue

                    if len(chunks) >= MAX_CHUNKS:
                        raise ValueError(
                            "Document collection is too large. "
                            "Try uploading fewer documents."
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


def build(chunks, encoder):

    if not chunks:
        raise ValueError("No document chunks to index.")

    index = None

    for start in range(0, len(chunks), BATCH_SIZE):

        batch = chunks[start:start + BATCH_SIZE]

        texts = [
            chunk["text"]
            for chunk in batch
        ]

        embeddings = encoder.encode(
            texts,
            batch_size=BATCH_SIZE,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False
        )

        vectors = np.ascontiguousarray(
            embeddings,
            dtype=np.float32
        )

        if index is None:
            dimension = vectors.shape[1]
            index = faiss.IndexFlatIP(dimension)

        index.add(vectors)

        del embeddings
        del vectors
        del texts
        del batch

    return index


def retrieve(question, chunks, index, encoder, k=7):

    if not chunks or index is None or index.ntotal == 0:
        return []

    question = question.strip()

    if not question:
        return []

    query_vector = encoder.encode(
        [question],
        normalize_embeddings=True,
        convert_to_numpy=True,
        show_progress_bar=False
    )

    query_vector = np.ascontiguousarray(
        query_vector,
        dtype=np.float32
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
