"""
Indexer — orchestrates chunk + embed + store pipeline.

Supports:
  - Full index: scan all files in the project, chunk, embed, store
  - Single-file reindex: remove old chunks, re-chunk, re-embed, store
  - Remove: delete all chunks for a file
"""
import os
import sys
import time
from chunker import chunk_file
from embedder import embed_documents_batch, check_ollama
from vector_db import store_chunks, remove_file, get_stats, list_indexed_files
from config import PROJECT_ROOT, INDEX_EXTENSIONS, CONTEXT_EXTENSIONS, SKIP_DIRS, SKIP_FILES


def _should_index(file_path: str) -> bool:
    """Check if a file should be indexed based on extension and skip rules."""
    _, ext = os.path.splitext(file_path)
    if ext not in INDEX_EXTENSIONS and ext not in CONTEXT_EXTENSIONS:
        return False
    basename = os.path.basename(file_path)
    if basename in SKIP_FILES:
        return False
    return True


def _collect_files() -> list[str]:
    """Walk the project directory and collect indexable files."""
    files = []
    for root, dirs, filenames in os.walk(PROJECT_ROOT):
        # Filter out skip directories in-place
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]

        for fname in filenames:
            full_path = os.path.join(root, fname)
            if _should_index(full_path):
                files.append(full_path)
    return sorted(files)


def index_file(file_path: str) -> int:
    """
    Index a single file: remove old chunks, chunk, embed, store.
    Returns number of chunks stored.
    """
    rel_path = os.path.relpath(file_path, PROJECT_ROOT)

    # Remove old chunks for this file
    remove_file(rel_path)

    # Chunk the file
    chunks = chunk_file(file_path)
    if not chunks:
        return 0

    # Embed all chunks
    texts = [c.text for c in chunks]
    embeddings = embed_documents_batch(texts)

    # Prepare for storage
    records = []
    for chunk, embedding in zip(chunks, embeddings):
        records.append({
            "source_file": rel_path,
            "chunk_text": chunk.text,
            "metadata": chunk.metadata,
            "embedding": embedding,
        })

    store_chunks(records)
    return len(records)


def remove_indexed_file(file_path: str):
    """Remove all chunks for a file from the index."""
    rel_path = os.path.relpath(file_path, PROJECT_ROOT)
    remove_file(rel_path)


def full_index() -> dict:
    """
    Full index of the project. Clears existing data and re-indexes everything.
    Returns stats dict.
    """
    files = _collect_files()
    total_chunks = 0
    indexed_files = 0
    skipped_files = 0
    start = time.time()

    print(f"Found {len(files)} files to index in {PROJECT_ROOT}")

    for i, file_path in enumerate(files):
        rel_path = os.path.relpath(file_path, PROJECT_ROOT)
        try:
            n = index_file(file_path)
            if n > 0:
                indexed_files += 1
                total_chunks += n
                print(f"  [{i+1}/{len(files)}] {rel_path} -> {n} chunks")
            else:
                skipped_files += 1
        except Exception as e:
            print(f"  [{i+1}/{len(files)}] ERROR {rel_path}: {e}")
            skipped_files += 1

    elapsed = time.time() - start
    stats = {
        "total_files": len(files),
        "indexed_files": indexed_files,
        "skipped_files": skipped_files,
        "total_chunks": total_chunks,
        "elapsed_seconds": round(elapsed, 2),
    }
    print(f"\nDone in {elapsed:.1f}s: {indexed_files} files, {total_chunks} chunks")
    return stats


if __name__ == "__main__":
    if not check_ollama():
        print("ERROR: Ollama is not running or nomic-embed-text is not available.")
        print("Run: ollama serve && ollama pull nomic-embed-text")
        sys.exit(1)

    print("Starting full index...")
    stats = full_index()
    print(f"\nStats: {stats}")
    print(f"DB: {get_stats()}")
