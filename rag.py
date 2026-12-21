import fitz
import numpy as np
import faiss
from langchain_text_splitters import RecursiveCharacterTextSplitter


def extract(files):
    splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=150)
    chunks = []
    for name, data in files:
        with fitz.open(stream=data, filetype='pdf') as doc:
            if doc.is_encrypted or len(doc) > 200:
                raise ValueError('Use unlocked PDFs with at most 200 pages each.')
            for i, page in enumerate(doc):
                for chunk in splitter.split_text(page.get_text().strip()):
                    chunks.append({'file': name, 'page': i+1, 'text': chunk})
                    if len(chunks) > 4000:
                        raise ValueError('Document collection is too large.')
    if not chunks:
        raise ValueError('No extractable text. Scanned PDFs require OCR.')
    return chunks


def build(chunks, encoder):
    vectors = np.asarray(encoder.encode([c['text'] for c in chunks], normalize_embeddings=True), dtype='float32')
    index = faiss.IndexFlatIP(vectors.shape[1]); index.add(vectors)
    return index


def retrieve(question, chunks, index, encoder, k=5):
    q = np.asarray(encoder.encode([question], normalize_embeddings=True), dtype='float32')
    scores, ids = index.search(q, min(k, len(chunks)))
    return [dict(chunks[i], score=float(s)) for s,i in zip(scores[0],ids[0]) if i >= 0]
