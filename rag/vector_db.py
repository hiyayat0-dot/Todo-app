"""
SQLite vector storage + numpy exact cosine similarity search.

Stores embeddings as raw float32 BLOBs in SQLite.
Loads all vectors into a numpy matrix for fast exact search.
Thread-safe via RLock with cache_dirty flag for lazy reload.

Based on the Obsidian RAG pattern — no FAISS, no ANN.
At small scale (<10K vectors), exact cosine via numpy is near-instant.
"""
import os
import json
import sqlite3
import struct
import threading
import numpy as np
from config import VECTOR_DB_PATH, EMBEDDING_DIM, DEFAULT_TOP_K


_lock = threading.RLock()
_matrix: np.ndarray | None = None
_chunk_ids: list[int] = []
_cache_dirty = True


def _get_conn() -> sqlite3.Connection:
    """Get a SQLite connection (creates DB + tables if needed)."""
    os.makedirs(os.path.dirname(VECTOR_DB_PATH), exist_ok=True)
    conn = sqlite3.connect(VECTOR_DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("""
        CREATE TABLE IF NOT EXISTS chunks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_file TEXT NOT NULL,
            chunk_text TEXT NOT NULL,
            metadata TEXT NOT NULL,
            embedding BLOB NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_source_file
        ON chunks(source_file)
    """)
    conn.commit()
    return conn


def _pack_vector(vec: list[float]) -> bytes:
    """Pack a float list into raw bytes."""
    return struct.pack(f"{len(vec)}f", *vec)


def _unpack_vector(blob: bytes) -> np.ndarray:
    """Unpack raw bytes into a numpy array."""
    n = len(blob) // 4  # 4 bytes per float32
    return np.array(struct.unpack(f"{n}f", blob), dtype=np.float32)


def store_chunks(chunks: list[dict]):
    """
    Store chunks with embeddings into SQLite.

    Each dict must have: source_file, chunk_text, metadata (dict), embedding (list[float])
    """
    global _cache_dirty
    conn = _get_conn()
    try:
        for chunk in chunks:
            conn.execute(
                "INSERT INTO chunks (source_file, chunk_text, metadata, embedding) VALUES (?, ?, ?, ?)",
                (
                    chunk["source_file"],
                    chunk["chunk_text"],
                    json.dumps(chunk["metadata"]),
                    _pack_vector(chunk["embedding"]),
                ),
            )
        conn.commit()
        with _lock:
            _cache_dirty = True
    finally:
        conn.close()


def remove_file(source_file: str):
    """Remove all chunks for a given source file."""
    global _cache_dirty
    conn = _get_conn()
    try:
        conn.execute("DELETE FROM chunks WHERE source_file = ?", (source_file,))
        conn.commit()
        with _lock:
            _cache_dirty = True
    finally:
        conn.close()


def _rebuild_matrix():
    """Load all embeddings from SQLite into a numpy matrix."""
    global _matrix, _chunk_ids, _cache_dirty
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT id, embedding FROM chunks").fetchall()
    finally:
        conn.close()

    if not rows:
        _matrix = None
        _chunk_ids = []
        _cache_dirty = False
        return

    ids = []
    vectors = []
    for row_id, blob in rows:
        ids.append(row_id)
        vectors.append(_unpack_vector(blob))

    mat = np.vstack(vectors)
    # L2 normalize for cosine similarity via dot product
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    norms[norms == 0] = 1  # avoid division by zero
    mat = mat / norms

    _chunk_ids = ids
    _matrix = mat
    _cache_dirty = False


def search(query_vector: list[float], top_k: int = DEFAULT_TOP_K) -> list[dict]:
    """
    Search for most similar chunks to query_vector.
    Returns list of dicts with: id, source_file, chunk_text, metadata, score
    """
    with _lock:
        global _cache_dirty
        if _cache_dirty or _matrix is None:
            _rebuild_matrix()

        if _matrix is None or len(_chunk_ids) == 0:
            return []

        # Normalize query vector
        qvec = np.array(query_vector, dtype=np.float32)
        norm = np.linalg.norm(qvec)
        if norm > 0:
            qvec = qvec / norm

        # Exact cosine similarity via dot product
        scores = _matrix @ qvec
        top_indices = np.argsort(scores)[::-1][:top_k]

        result_ids = [_chunk_ids[i] for i in top_indices]
        result_scores = [float(scores[i]) for i in top_indices]

    # Fetch metadata from SQLite
    conn = _get_conn()
    try:
        results = []
        for chunk_id, score in zip(result_ids, result_scores):
            row = conn.execute(
                "SELECT source_file, chunk_text, metadata FROM chunks WHERE id = ?",
                (chunk_id,),
            ).fetchone()
            if row:
                results.append({
                    "id": chunk_id,
                    "source_file": row[0],
                    "chunk_text": row[1],
                    "metadata": json.loads(row[2]),
                    "score": score,
                })
        return results
    finally:
        conn.close()


def list_indexed_files() -> list[dict]:
    """List all indexed files with chunk counts."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT source_file, COUNT(*) as chunk_count FROM chunks GROUP BY source_file ORDER BY source_file"
        ).fetchall()
        return [{"source_file": r[0], "chunk_count": r[1]} for r in rows]
    finally:
        conn.close()


def get_file_chunks(source_file: str) -> list[dict]:
    """Get all chunks for a specific file."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT id, chunk_text, metadata FROM chunks WHERE source_file = ? ORDER BY id",
            (source_file,),
        ).fetchall()
        return [
            {
                "id": r[0],
                "chunk_text": r[1],
                "metadata": json.loads(r[2]),
            }
            for r in rows
        ]
    finally:
        conn.close()


def get_stats() -> dict:
    """Get database statistics."""
    conn = _get_conn()
    try:
        total = conn.execute("SELECT COUNT(*) FROM chunks").fetchone()[0]
        files = conn.execute("SELECT COUNT(DISTINCT source_file) FROM chunks").fetchone()[0]
        return {"total_chunks": total, "total_files": files}
    finally:
        conn.close()
