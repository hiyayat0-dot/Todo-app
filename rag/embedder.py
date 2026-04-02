"""
Ollama embedding wrapper using nomic-embed-text.
768-dim float32 vectors via local Metal GPU acceleration.

IMPORTANT: nomic-embed-text requires task-type prefixes for best results:
  - "search_document: <text>" when storing/indexing
  - "search_query: <text>" when querying
"""
import json
import time
import urllib.request
import urllib.error
from config import OLLAMA_URL, OLLAMA_MODEL, EMBED_BATCH_SIZE

MAX_RETRIES = 3
RETRY_DELAY = 1.0  # seconds


def _embed_raw(text: str) -> list[float]:
    """Raw embedding call to Ollama. No prefix added."""
    payload = json.dumps({
        "model": OLLAMA_MODEL,
        "prompt": text,
    }).encode("utf-8")

    req = urllib.request.Request(
        OLLAMA_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
    )

    last_error = None
    for attempt in range(MAX_RETRIES):
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return data["embedding"]
        except (urllib.error.URLError, urllib.error.HTTPError) as e:
            last_error = e
            if attempt < MAX_RETRIES - 1:
                time.sleep(RETRY_DELAY * (attempt + 1))

    raise ConnectionError(
        f"Cannot reach Ollama at {OLLAMA_URL} after {MAX_RETRIES} attempts. "
        f"Is 'ollama serve' running? Error: {last_error}"
    )


def embed_document(text: str) -> list[float]:
    """Embed a document/chunk for storage. Adds 'search_document:' prefix."""
    return _embed_raw(f"search_document: {text}")


def embed_query(text: str) -> list[float]:
    """Embed a search query. Adds 'search_query:' prefix."""
    return _embed_raw(f"search_query: {text}")


def embed_documents_batch(texts: list[str]) -> list[list[float]]:
    """Embed a list of documents in batches. Returns list of 768-dim vectors."""
    results = []
    for i in range(0, len(texts), EMBED_BATCH_SIZE):
        batch = texts[i : i + EMBED_BATCH_SIZE]
        for text in batch:
            results.append(embed_document(text))
    return results


def check_ollama() -> bool:
    """Check if Ollama is running and the model is available."""
    try:
        _embed_raw("test")
        return True
    except (ConnectionError, Exception):
        return False
