# /// script
# requires-python = ">=3.12"
# dependencies = ["mcp>=1.20.0", "numpy>=1.24.0"]
# ///
"""
MCP Server for the Todo App RAG system.
Exposes semantic search over the codebase as tools for Claude Code.

Transport: stdio (Claude Code connects directly)
Tools: search_codebase, list_files, get_file_chunks, get_stats
"""
import sys
import os

# Ensure the rag directory is in the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from mcp.server.fastmcp import FastMCP
from embedder import embed_query, check_ollama
from vector_db import search, list_indexed_files, get_file_chunks, get_stats
from config import DEFAULT_TOP_K

mcp = FastMCP("todo-app-rag")


@mcp.tool()
def search_codebase(query: str, top_k: int = DEFAULT_TOP_K) -> str:
    """
    Semantic search across the todo-app codebase.
    Use this to find relevant code when you need to understand how something works,
    where something is implemented, or find related code patterns.

    Args:
        query: Natural language query (e.g. "how is authentication handled",
               "where are todos stored", "SSE streaming implementation")
        top_k: Number of results to return (default 5)
    """
    if not check_ollama():
        return "ERROR: Ollama is not running. Start it with: ollama serve"

    query_embedding = embed_query(query)
    results = search(query_embedding, top_k=top_k)

    if not results:
        return "No results found. The index may be empty — run: python indexer.py"

    output_parts = []
    for i, r in enumerate(results, 1):
        meta = r["metadata"]
        section = meta.get("section", "")
        section_str = f" (section: {section})" if section else ""
        output_parts.append(
            f"--- Result {i} [score: {r['score']:.3f}] ---\n"
            f"File: {r['source_file']}{section_str}\n"
            f"```\n{r['chunk_text']}\n```"
        )

    return "\n\n".join(output_parts)


@mcp.tool()
def list_indexed_files_tool() -> str:
    """
    List all files currently indexed in the RAG system with their chunk counts.
    Use this to see what's been indexed and verify coverage.
    """
    files = list_indexed_files()
    if not files:
        return "No files indexed. Run: python indexer.py"

    lines = [f"Indexed {len(files)} files:\n"]
    for f in files:
        lines.append(f"  {f['source_file']} ({f['chunk_count']} chunks)")

    stats = get_stats()
    lines.append(f"\nTotal: {stats['total_chunks']} chunks across {stats['total_files']} files")
    return "\n".join(lines)


@mcp.tool()
def get_chunks_for_file(source_file: str) -> str:
    """
    Get all indexed chunks for a specific file.
    Use this to see how a file was chunked and what content is indexed.

    Args:
        source_file: Relative path from project root (e.g. "server/agent.ts")
    """
    chunks = get_file_chunks(source_file)
    if not chunks:
        return f"No chunks found for '{source_file}'. Check the path with list_indexed_files_tool."

    parts = []
    for c in chunks:
        meta = c["metadata"]
        section = meta.get("section", "")
        section_str = f" [{section}]" if section else ""
        parts.append(
            f"--- Chunk {c['id']}{section_str} ---\n"
            f"```\n{c['chunk_text']}\n```"
        )

    return f"File: {source_file} ({len(chunks)} chunks)\n\n" + "\n\n".join(parts)


@mcp.tool()
def rag_stats() -> str:
    """
    Get statistics about the RAG index.
    Shows total chunks, total files, and whether Ollama is running.
    """
    stats = get_stats()
    ollama_ok = check_ollama()
    return (
        f"RAG Index Stats:\n"
        f"  Total files: {stats['total_files']}\n"
        f"  Total chunks: {stats['total_chunks']}\n"
        f"  Ollama status: {'running' if ollama_ok else 'NOT RUNNING'}\n"
        f"  Embedding model: nomic-embed-text (768-dim)"
    )


if __name__ == "__main__":
    mcp.run()
