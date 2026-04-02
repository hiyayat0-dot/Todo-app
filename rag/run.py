"""
Convenience runner: indexes the codebase, then starts the file watcher.
Usage: python run.py
"""
import sys
from embedder import check_ollama
from indexer import full_index
from watcher import start_watcher


def main():
    if not check_ollama():
        print("ERROR: Ollama is not running or nomic-embed-text is not available.")
        print("Fix:")
        print("  1. brew install ollama")
        print("  2. ollama serve")
        print("  3. ollama pull nomic-embed-text")
        sys.exit(1)

    print("=== Step 1: Full index ===")
    full_index()

    print("\n=== Step 2: Starting file watcher ===")
    start_watcher(blocking=True)


if __name__ == "__main__":
    main()
