"""
Configuration for the Todo App RAG system.
All constants and paths in one place.
"""
import os

# --- Paths ---
PROJECT_ROOT = os.path.expanduser("~/todo-app")
RAG_ROOT = os.path.dirname(os.path.abspath(__file__))
VECTOR_DB_PATH = os.path.join(RAG_ROOT, "vector_db", "vectors.sqlite3")

# --- File indexing ---
# Extensions to index (focused on source code)
INDEX_EXTENSIONS = {".ts", ".tsx", ".js", ".jsx"}

# Also index these extensions but with lower priority
CONTEXT_EXTENSIONS = {".md", ".json", ".css", ".html"}

# Directories to skip
SKIP_DIRS = {
    "node_modules", "dist", ".git", ".claude", "vector_db",
    "logs", "__pycache__", ".next", "coverage", "rag",
    "Context", ".vercel", "public",
}

# Files to skip
SKIP_FILES = {
    "package-lock.json", "package.json", "tsconfig.json",
    "tsconfig.app.json", "tsconfig.node.json", "eslint.config.js",
    "vite.config.ts", "index.html", "README.md", "CHANGELOG.md",
    "AGENTS.md",
}

# --- Ollama ---
OLLAMA_URL = "http://localhost:11434/api/embeddings"
OLLAMA_MODEL = "nomic-embed-text"
EMBEDDING_DIM = 768
EMBED_BATCH_SIZE = 10

# --- Chunker ---
# Tiered thresholds (bytes)
TIER1_MAX = 10_000       # < 10KB: split by top-level constructs only
TIER2_MAX = 30_000       # 10-30KB: split by constructs, then subdivide large blocks
TIER3_SLIDING_WINDOW = 2000  # > 30KB: sliding window size (chars)
TIER3_OVERLAP = 300          # sliding window overlap (chars)
MIN_CHUNK_LENGTH = 50        # discard chunks shorter than this
MAX_CHUNK_LENGTH = 3000      # force subdivide chunks larger than this

# --- Search ---
DEFAULT_TOP_K = 5

# --- Watcher ---
DEBOUNCE_SECONDS = 2.0
